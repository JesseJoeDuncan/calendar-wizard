import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { cutoutWithSam2 } from "./sam2.js";
import { getRemoveBgUsage, incrementRemoveBgUsage, type RemoveBgUsage } from "./removeBgUsage.js";
import { addCutoutHistoryEntry, replaceCutoutHistoryUrl, type CutoutHistoryEntry } from "./cutoutHistory.js";
import { CACHE_DIR, readHiResSourceBytes, readSourceBytes, refineFromMask } from "./cutoutRefine.js";

async function ensureCacheDir() {
  await mkdir(CACHE_DIR, { recursive: true });
}

function hashKey(input: string): string {
  return createHash("sha1").update(input).digest("hex");
}

async function removeBgFromBuffer(buffer: Buffer): Promise<Buffer> {
  const apiKey = process.env.REMOVEBG_API_KEY;
  if (!apiKey) throw new Error("REMOVEBG_API_KEY is not set");

  const form = new FormData();
  form.append("size", "auto");
  form.append("image_file", new Blob([buffer]), "image.jpg");

  const res = await fetch("https://api.remove.bg/v1.0/removebg", {
    method: "POST",
    headers: { "X-Api-Key": apiKey },
    body: form as any,
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`remove.bg failed: ${res.status} ${text}`);
  }
  const arrayBuf = await res.arrayBuffer();
  return Buffer.from(arrayBuf);
}

/** Cuts out the subject from a source image, caching the result on disk keyed by source. */
export async function cutoutFromSource(source: string | Buffer): Promise<{ cutoutPath: string; buffer: Buffer }> {
  await ensureCacheDir();

  const key =
    typeof source === "string" ? hashKey(source) : hashKey(source.toString("base64").slice(0, 5000));
  const filePath = path.join(CACHE_DIR, `${key}.png`);

  try {
    const cached = await readFile(filePath);
    return { cutoutPath: filePath, buffer: cached };
  } catch {
    // not cached yet
  }

  let inputBuffer: Buffer;
  if (typeof source === "string") {
    const res = await fetch(source);
    if (!res.ok) throw new Error(`Failed to fetch source image: ${res.status}`);
    inputBuffer = Buffer.from(await res.arrayBuffer());
  } else {
    inputBuffer = source;
  }

  // Prefer SAM2 when configured; it no-ops (returns null) if unavailable or unconfident,
  // in which case we fall back to remove.bg. Pass the already-fetched buffer to avoid a second fetch.
  const cutoutBuffer = (await cutoutWithSam2(inputBuffer)) ?? (await removeBgFromBuffer(inputBuffer));
  await writeFile(filePath, cutoutBuffer);
  return { cutoutPath: filePath, buffer: cutoutBuffer };
}

export function cutoutCacheDir(): string {
  return CACHE_DIR;
}

/**
 * The "Auto Cut-out" special-element button's backend — deliberately remove.bg-only (not the
 * SAM2-first hybrid above), since that's explicitly what's being metered against the 50/month quota
 * shown in the UI. Cached by source URL under its own key prefix, distinct from cutoutFromSource's
 * cache, so a hit here always really was a remove.bg result. Usage only increments on a genuine
 * cache miss (an actual API call) — never on a cache hit.
 */
export async function autoCutoutFromUrl(url: string): Promise<{ cutoutUrl: string; usage: RemoveBgUsage; history: CutoutHistoryEntry[] }> {
  await ensureCacheDir();
  const key = hashKey(`removebg:${url}`);
  const rawName = `${key}.png`;
  const rawUrl = `/cache-images/${rawName}`;

  // 1. remove.bg's own result (small — free-tier previews are ~0.25 megapixels). Metered only on a real API call.
  let raw: Buffer;
  let usage: RemoveBgUsage | null = null;
  try {
    raw = await readFile(path.join(CACHE_DIR, rawName));
  } catch {
    raw = await removeBgFromBuffer(await readSourceBytes(url));
    await writeFile(path.join(CACHE_DIR, rawName), raw);
    usage = await incrementRemoveBgUsage();
  }

  // 2. Keep only its SHAPE and re-cut the full-size photo with it, so the cut-out is as sharp as the photo.
  //    (Costs nothing extra; if anything goes wrong the raw result is used as before.)
  const cutoutUrl = await ensureRefinedAuto(url, key, raw, rawUrl);

  await replaceCutoutHistoryUrl(url, rawUrl, cutoutUrl); // older history entries pointing at the small version now show the sharp one
  const history = await addCutoutHistoryEntry(url, { url: cutoutUrl, kind: "auto" });
  return { cutoutUrl, usage: usage ?? (await getRemoveBgUsage()), history };
}

async function ensureRefinedAuto(sourceUrl: string, key: string, raw: Buffer, rawUrl: string): Promise<string> {
  const name = `refined-${key}.png`;
  const file = path.join(CACHE_DIR, name);
  try {
    await readFile(file);
    return `/cache-images/${name}`;
  } catch {
    // not built yet
  }
  try {
    const refined = await refineFromMask(raw, await readHiResSourceBytes(sourceUrl));
    await writeFile(file, refined);
    return `/cache-images/${name}`;
  } catch (err) {
    console.error("Cutout refinement failed; using remove.bg's original result", err);
    return rawUrl;
  }
}
