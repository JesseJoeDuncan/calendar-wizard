import { readFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { uploadsDir } from "../routes/images.js";

/**
 * Full-resolution cut-outs.
 *
 * remove.bg's free tier returns a small (~0.25 megapixel) PNG, far below the photo it was cut from.
 * We keep only its SHAPE (the alpha channel), stretch that onto the photo's full-size original, and
 * take every colour from the original — so the cut-out is as sharp as the photo itself. Manual
 * cut-outs get the same treatment: their outlines are re-cut from the original instead of from the
 * editor's smaller working copy.
 */

export const CACHE_DIR = path.resolve("data/cache/images");

/** Regions composited per pass in compositeRegions (bounds peak memory). */
const REGION_CHUNK = 6;

/** Longest side of a refined cut-out, px. Sharp enough for 300 DPI print; far smaller than a 4K original's PNG. */
export const REFINED_MAX_SIDE = 2560;

/** Mean RGB difference (0–255) under which a cut-out is accepted as belonging to a photo. Same photo ≈ 2–6; a different photo is far higher. */
const PAIRING_MAX_DIFF = 18;
/** Allowed relative aspect-ratio mismatch between a cut-out and its photo (rounding in resized copies). */
const ASPECT_TOLERANCE = 0.02;

export interface CutoutRegion {
  mode: "add" | "subtract";
  points: number[];
}

/** TMDB serves each image at fixed sizes; "original" is the full-resolution file for the same image (same aspect ratio). */
export function hiResSourceUrl(url: string): string {
  return url.replace(/^(https:\/\/image\.tmdb\.org\/t\/p\/)(?:w|h)\d+(\/.+)$/, "$1original$2");
}

/** Reads bytes for a source that may be a fetchable absolute URL, or a path served locally by this same server (e.g. "/uploads/xxx.jpg"). */
export async function readSourceBytes(url: string): Promise<Buffer> {
  if (url.startsWith("/uploads/")) return readFile(path.join(uploadsDir(), path.basename(url)));
  if (url.startsWith("/cache-images/")) return readFile(path.join(CACHE_DIR, path.basename(url)));
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to fetch source image: ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}

/** The full-size original of a card photo, falling back to the URL itself if the original can't be fetched. */
export async function readHiResSourceBytes(url: string): Promise<Buffer> {
  const hi = hiResSourceUrl(url);
  if (hi !== url) {
    try {
      return await readSourceBytes(hi);
    } catch {
      // fall through to the working copy
    }
  }
  return readSourceBytes(url);
}

/** Pixel size of an image after EXIF orientation is applied — what a browser would draw. */
export async function orientedSize(bytes: Buffer): Promise<{ width: number; height: number }> {
  const meta = await sharp(bytes).metadata();
  const swap = (meta.orientation ?? 1) >= 5;
  const w = meta.width ?? 0;
  const h = meta.height ?? 0;
  return swap ? { width: h, height: w } : { width: w, height: h };
}

function targetSize(srcW: number, srcH: number, maxSide: number): { w: number; h: number } {
  const scale = Math.min(1, maxSide / Math.max(srcW, srcH)); // never upscale past the source's own pixels
  return { w: Math.max(1, Math.round(srcW * scale)), h: Math.max(1, Math.round(srcH * scale)) };
}

/** The source photo as raw RGB at the target size. */
async function sourceRgb(bytes: Buffer, w: number, h: number): Promise<Buffer> {
  return sharp(bytes).rotate().resize(w, h, { fit: "fill", kernel: "lanczos3" }).removeAlpha().raw().toBuffer();
}

/**
 * Joins raw RGB and a raw 8-bit alpha plane into a PNG. Colour under fully transparent pixels is
 * zeroed first: it's invisible anyway, but left as photo detail it would make the PNG ~4x larger.
 */
async function joinPng(rgb: Buffer, alpha: Uint8Array | Buffer, w: number, h: number): Promise<Buffer> {
  for (let i = 0; i < w * h; i++) {
    if (alpha[i] === 0) rgb[i * 3] = rgb[i * 3 + 1] = rgb[i * 3 + 2] = 0;
  }
  return sharp(rgb, { raw: { width: w, height: h, channels: 3 } })
    .joinChannel(Buffer.from(alpha.buffer, alpha.byteOffset, alpha.length), { raw: { width: w, height: h, channels: 1 } })
    .png({ compressionLevel: 9 })
    .toBuffer();
}

/** The first channel of an interleaved raw buffer, as a tightly packed plane of `pixels` bytes. */
function firstPlane(data: Buffer, channels: number, pixels: number): Uint8Array {
  if (channels === 1) return new Uint8Array(data.buffer, data.byteOffset, pixels);
  const plane = new Uint8Array(pixels);
  for (let i = 0; i < pixels; i++) plane[i] = data[i * channels];
  return plane;
}

/** Turns a stretched, therefore soft, alpha edge back into a clean one: values under 25% vanish, over 75% become solid, smooth in between. */
function sharpenEdge(alpha: Uint8Array): Uint8Array {
  const out = new Uint8Array(alpha.length);
  for (let i = 0; i < alpha.length; i++) {
    const t = Math.min(1, Math.max(0, (alpha[i] / 255 - 0.25) / 0.5));
    out[i] = Math.round(t * t * (3 - 2 * t) * 255);
  }
  return out;
}

/**
 * Builds a full-resolution cut-out from a small cut-out PNG (e.g. remove.bg's) and the full-size
 * photo: the PNG supplies only the shape.
 */
export async function refineFromMask(maskPng: Buffer, sourceBytes: Buffer, maxSide = REFINED_MAX_SIDE): Promise<Buffer> {
  const src = await orientedSize(sourceBytes);
  const { w, h } = targetSize(src.width, src.height, maxSide);

  // 1. the mask's alpha plane, as its own single-channel image
  const mask = await sharp(maskPng).ensureAlpha().extractChannel(3).raw().toBuffer({ resolveWithObject: true });
  // 2. stretched to the target size with a high-quality kernel
  const resized = await sharp(mask.data, { raw: { width: mask.info.width, height: mask.info.height, channels: 1 } })
    .resize(w, h, { fit: "fill", kernel: "lanczos3" })
    .raw()
    .toBuffer({ resolveWithObject: true });
  // sharp may hand a greyscale result back as 1 or as 3 identical channels — take the first plane either way
  const stretched = firstPlane(resized.data, resized.info.channels, w * h);
  // 3. edges re-tightened, colours from the original
  return joinPng(await sourceRgb(sourceBytes, w, h), sharpenEdge(stretched), w, h);
}

/**
 * Re-cuts a manual selection from the full-size photo. `regions` are in the pixel space of the image
 * they were drawn on (`baseW`×`baseH`, the editor's working copy); they're scaled to the target size.
 * Regions apply in order — "add" paints, "subtract" erases — exactly like the lasso tool's preview.
 */
export async function compositeRegions(sourceBytes: Buffer, regions: CutoutRegion[], baseW: number, baseH: number, maxSide = REFINED_MAX_SIDE): Promise<Buffer> {
  const src = await orientedSize(sourceBytes);
  const { w, h } = targetSize(src.width, src.height, maxSide);
  const sx = w / baseW;
  const sy = h / baseH;

  // Each region is rendered only inside its own bounding box (not as a full-frame layer): a selection
  // can have dozens of regions, and full-frame layers would need hundreds of MB.
  const layers: { input: Buffer; left: number; top: number; blend: "over" | "dest-out" }[] = [];
  for (const r of regions) {
    if (r.points.length < 6) continue;
    const xs: number[] = [];
    const ys: number[] = [];
    for (let i = 0; i + 1 < r.points.length; i += 2) {
      xs.push(r.points[i] * sx);
      ys.push(r.points[i + 1] * sy);
    }
    const left = Math.max(0, Math.floor(Math.min(...xs)) - 1);
    const top = Math.max(0, Math.floor(Math.min(...ys)) - 1);
    const right = Math.min(w, Math.ceil(Math.max(...xs)) + 1);
    const bottom = Math.min(h, Math.ceil(Math.max(...ys)) + 1);
    const bw = right - left;
    const bh = bottom - top;
    if (bw < 1 || bh < 1) continue; // entirely outside the image
    const pts = xs.map((x, i) => `${(x - left).toFixed(2)},${(ys[i] - top).toFixed(2)}`).join(" ");
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${bw}" height="${bh}"><polygon points="${pts}" fill="#fff"/></svg>`;
    layers.push({ input: Buffer.from(svg), left, top, blend: r.mode === "add" ? "over" : "dest-out" });
  }
  if (layers.length === 0) throw new Error("No usable regions");

  // Applied in order, a few layers at a time, so memory stays bounded however many regions there are.
  let rgba: Buffer = Buffer.alloc(w * h * 4); // transparent
  for (let i = 0; i < layers.length; i += REGION_CHUNK) {
    rgba = await sharp(rgba, { raw: { width: w, height: h, channels: 4 } })
      .composite(layers.slice(i, i + REGION_CHUNK))
      .raw()
      .toBuffer();
  }
  const alpha = await sharp(rgba, { raw: { width: w, height: h, channels: 4 } }).extractChannel(3).raw().toBuffer();
  return joinPng(await sourceRgb(sourceBytes, w, h), alpha, w, h);
}

export interface PairingCheck {
  ok: boolean;
  /** Mean RGB difference over the cut-out's solid interior (lower = more alike). */
  diff: number;
  /** Number of interior pixels compared. */
  samples: number;
  aspectDelta: number;
  reason?: string;
}

/**
 * Does this cut-out really come from this photo? A cut-out PNG carries its own pixels, so it
 * would keep looking right even if the card's photo had since been swapped — and re-cutting from a
 * DIFFERENT photo would silently change what the card shows. So before upgrading, the cut-out's
 * solid interior is compared pixel-by-pixel with the photo shrunk to the same size.
 */
export async function verifyPairing(cutoutPng: Buffer, sourceBytes: Buffer): Promise<PairingCheck> {
  const cut = await sharp(cutoutPng).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: cw, height: ch } = cut.info;
  const src = await orientedSize(sourceBytes);
  const aspectDelta = Math.abs(cw / ch - src.width / src.height) / (src.width / src.height);
  if (aspectDelta > ASPECT_TOLERANCE) return { ok: false, diff: Infinity, samples: 0, aspectDelta, reason: "different shape than the photo" };

  const photo = await sourceRgb(sourceBytes, cw, ch);
  let sum = 0;
  let samples = 0;
  for (let i = 0, p = 0; i < cw * ch; i++, p += 3) {
    if (cut.data[i * 4 + 3] < 250) continue;
    sum += (Math.abs(cut.data[i * 4] - photo[p]) + Math.abs(cut.data[i * 4 + 1] - photo[p + 1]) + Math.abs(cut.data[i * 4 + 2] - photo[p + 2])) / 3;
    samples++;
  }
  if (samples < 200) return { ok: false, diff: Infinity, samples, aspectDelta, reason: "not enough solid pixels to verify" };
  const diff = sum / samples;
  return { ok: diff <= PAIRING_MAX_DIFF, diff, samples, aspectDelta, reason: diff <= PAIRING_MAX_DIFF ? undefined : "pixels don't match this photo" };
}
