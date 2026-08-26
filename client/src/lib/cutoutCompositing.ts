import { traceAlphaContours } from "./contourTrace";

export interface CutoutRegion {
  mode: "add" | "subtract";
  /** Flat [x,y,x,y,...] polygon points, in the source image's own natural pixel coordinates. */
  points: number[];
}

function pathForRegion(ctx: CanvasRenderingContext2D, points: number[]) {
  ctx.beginPath();
  ctx.moveTo(points[0], points[1]);
  for (let i = 2; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1]);
  ctx.closePath();
}

/**
 * A binary (opaque-white / transparent) mask built by painting each region in order — "add" regions
 * with normal compositing, "subtract" regions punched out with destination-out — so later regions
 * correctly union or subtract from earlier ones regardless of overlap. `renderScale` draws at a
 * fraction of naturalWidth/Height (points stay in natural coordinates; the canvas itself is scaled)
 * — used for a cheap low-res preview mask to trace marching-ants contours from, versus the full-res
 * mask used for the actual export.
 */
export function buildMaskCanvas(regions: CutoutRegion[], naturalWidth: number, naturalHeight: number, renderScale = 1): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(naturalWidth * renderScale));
  canvas.height = Math.max(1, Math.round(naturalHeight * renderScale));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("2D context unavailable");
  ctx.scale(renderScale, renderScale);
  ctx.fillStyle = "#fff";
  for (const region of regions) {
    ctx.globalCompositeOperation = region.mode === "add" ? "source-over" : "destination-out";
    pathForRegion(ctx, region.points);
    ctx.fill();
  }
  return canvas;
}

/** Composites `image` through `regions`, producing a cutout PNG blob at the image's own natural size — pixel-for-pixel aligned to the source, so it can be drawn later with the exact same transform as the source image. */
export function compositeCutout(image: HTMLImageElement, regions: CutoutRegion[]): Promise<Blob> {
  const w = image.naturalWidth;
  const h = image.naturalHeight;
  const mask = buildMaskCanvas(regions, w, h);
  const out = document.createElement("canvas");
  out.width = w;
  out.height = h;
  const ctx = out.getContext("2d");
  if (!ctx) throw new Error("2D context unavailable");
  ctx.drawImage(image, 0, 0, w, h);
  ctx.globalCompositeOperation = "destination-in";
  ctx.drawImage(mask, 0, 0);
  return new Promise((resolve, reject) => {
    out.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Canvas toBlob failed"))), "image/png");
  });
}

/** The "marching ants" contour(s) for the current composited selection — traced on a small low-res render of the mask (not the full-res export) since this is a decorative overlay, then scaled back to the source image's natural coordinates. */
export function traceRegionContours(regions: CutoutRegion[], naturalWidth: number, naturalHeight: number, maxDim = 400): number[][] {
  if (regions.length === 0) return [];
  const scale = Math.min(1, maxDim / Math.max(naturalWidth, naturalHeight));
  const canvas = buildMaskCanvas(regions, naturalWidth, naturalHeight, scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) return [];
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const contours = traceAlphaContours(data, { maxDim });
  return contours.map((pts) => pts.map((v) => v / scale));
}

/**
 * Converts an already-cutout (alpha-masked) image — typically a remove.bg result — into "add"
 * regions in `targetW`x`targetH` coordinates (the ORIGINAL source image's natural size, which is
 * what the lasso tool displays and what regions are always expressed in), so clicking "Manual
 * Cut-out" after an auto cut-out lets the user add/subtract from it instead of starting over. Traced
 * at a higher resolution than the decorative ants overlay, since this becomes real, editable/exported
 * shape data, not just a preview.
 */
export function seedRegionsFromAlphaImage(alphaImg: HTMLImageElement, targetW: number, targetH: number, maxDim = 1000): CutoutRegion[] {
  const canvas = document.createElement("canvas");
  canvas.width = alphaImg.naturalWidth;
  canvas.height = alphaImg.naturalHeight;
  const ctx = canvas.getContext("2d");
  if (!ctx) return [];
  ctx.drawImage(alphaImg, 0, 0);
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const contours = traceAlphaContours(data, { maxDim });
  const rescaleX = targetW / alphaImg.naturalWidth;
  const rescaleY = targetH / alphaImg.naturalHeight;
  return contours.map((points) => ({
    mode: "add" as const,
    points: points.map((v, i) => (i % 2 === 0 ? v * rescaleX : v * rescaleY)),
  }));
}
