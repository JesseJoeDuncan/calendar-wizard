import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { uploadsDir } from "../routes/images.js";
import { cutoutWithSam2 } from "./sam2.js";
import { getRemoveBgUsage, incrementRemoveBgUsage, type RemoveBgUsage } from "./removeBgUsage.js";
import { addCutoutHistoryEntry, type CutoutHistoryEntry } from "./cutoutHistory.js";

const CACHE_DIR = path.resolve("data/cache/images");

async function ensureCacheDir() {
  await mkdir(CACHE_DIR, { recursive: true });
}

function hashKey(input: string): string {
  return createHash("sha1").update(input).digest("hex");
}

/** Reads bytes for a source that may be a fetchable absolute URL, or a path served locally by this same server (e.g. "/uploads/xxx.jpg") that fetch() can't resolve without a base. */
async function readSourceBytes(url: string): Promise<Buffer> {
  if (url.startsWith("/uploads/")) {
    return readFile(path.join(uploadsDir(), path.basename(url)));
  }
  if (url.startsWith("/cache-images/")) {
    return readFile(path.join(CACHE_DIR, path.basename(url)));
  }
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to fetch source image: ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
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
  const filePath = path.join(CACHE_DIR, `${key}.png`);
  const cutoutUrl = `/cache-images/${path.basename(filePath)}`;

  try {
    await readFile(filePath);
    const history = await addCutoutHistoryEntry(url, { url: cutoutUrl, kind: "auto" });
    return { cutoutUrl, usage: await getRemoveBgUsage(), history };
  } catch {
    // not cached yet
  }

  const inputBuffer = await readSourceBytes(url);
  const cutoutBuffer = await removeBgFromBuffer(inputBuffer);
  await writeFile(filePath, cutoutBuffer);
  const usage = await incrementRemoveBgUsage();
  const history = await addCutoutHistoryEntry(url, { url: cutoutUrl, kind: "auto" });
  return { cutoutUrl, usage, history };
}
