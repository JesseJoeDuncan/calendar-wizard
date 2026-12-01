/**
 * "Feather edge" for subject cut-outs: softens the silhouette's edge so the cut-out blends into the
 * card instead of ending in a hard line.
 *
 * The colours are never touched — only the alpha is changed: the cut-out's own alpha is multiplied
 * by a blurred copy of itself. Deep inside the subject the blurred copy is fully opaque (no change),
 * outside it's transparent (nothing to draw), and right at the edge it ramps down, so the fade sits
 * just inside the outline. The blur is done on a reduced-size copy of the silhouette (it's soft
 * anyway), which keeps dragging the slider fast even on a 2560px cut-out.
 */

/** Longest side of the working copy the blur runs on. */
const MASK_MAX_SIDE = 1024;

function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

/** In-place box blur of the alpha channel of RGBA `data` (running sums, so cost doesn't grow with the radius). */
function boxBlurAlpha(data: Uint8ClampedArray, w: number, h: number, radius: number): void {
  const r = Math.max(1, Math.round(radius));
  const tmp = new Float32Array(w * h);
  const win = 2 * r + 1;
  // horizontal pass: data alpha -> tmp
  for (let y = 0; y < h; y++) {
    const row = y * w;
    let sum = 0;
    for (let x = -r; x <= r; x++) sum += x >= 0 && x < w ? data[(row + x) * 4 + 3] : 0;
    for (let x = 0; x < w; x++) {
      tmp[row + x] = sum / win;
      const add = x + r + 1;
      const drop = x - r;
      sum += (add < w ? data[(row + add) * 4 + 3] : 0) - (drop >= 0 ? data[(row + drop) * 4 + 3] : 0);
    }
  }
  // vertical pass: tmp -> data alpha
  for (let x = 0; x < w; x++) {
    let sum = 0;
    for (let y = -r; y <= r; y++) sum += y >= 0 && y < h ? tmp[y * w + x] : 0;
    for (let y = 0; y < h; y++) {
      data[(y * w + x) * 4 + 3] = sum / win;
      const add = y + r + 1;
      const drop = y - r;
      sum += (add < h ? tmp[add * w + x] : 0) - (drop >= 0 ? tmp[drop * w + x] : 0);
    }
  }
}

/** Blurs the alpha of `canvas` in place, with a gaussian of the given sigma (px). */
function blurAlpha(canvas: HTMLCanvasElement, sigma: number): void {
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  const hasFilter = "filter" in (ctx as object);
  if (hasFilter) {
    const copy = makeCanvas(canvas.width, canvas.height);
    copy.getContext("2d")!.drawImage(canvas, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.filter = `blur(${sigma}px)`;
    ctx.drawImage(copy, 0, 0);
    ctx.filter = "none";
    return;
  }
  // No canvas filters (older Safari): three box blurs approximate a gaussian.
  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const boxRadius = (sigma * 1.73) / 2; // three passes of this width ≈ gaussian of `sigma`
  for (let i = 0; i < 3; i++) boxBlurAlpha(imageData.data, canvas.width, canvas.height, boxRadius);
  ctx.putImageData(imageData, 0, 0);
}

/**
 * Returns a canvas the same size as `img` with its edge feathered. `radius` is the width of the fade
 * in the image's own pixels. A radius of 0 (or less) returns the image untouched.
 */
export function featherImage(img: HTMLImageElement, radius: number): CanvasImageSource {
  if (radius <= 0.05) return img;
  const w = img.width;
  const h = img.height;
  const s = Math.min(1, MASK_MAX_SIDE / Math.max(w, h));
  const mw = Math.max(1, Math.round(w * s));
  const mh = Math.max(1, Math.round(h * s));
  const sigma = Math.max(0.4, (radius * s) / 2);
  const pad = Math.ceil(sigma * 3);

  // the silhouette: the cut-out's alpha as solid white, padded so the blur isn't clipped at the borders
  const mask = makeCanvas(mw + pad * 2, mh + pad * 2);
  const mctx = mask.getContext("2d", { willReadFrequently: true })!;
  mctx.drawImage(img, pad, pad, mw, mh);
  mctx.globalCompositeOperation = "source-in";
  mctx.fillStyle = "#fff";
  mctx.fillRect(0, 0, mask.width, mask.height);
  mctx.globalCompositeOperation = "source-over";
  blurAlpha(mask, sigma);

  // the original colours, keeping only where the blurred silhouette is opaque
  const out = makeCanvas(w, h);
  const octx = out.getContext("2d")!;
  octx.drawImage(img, 0, 0, w, h);
  octx.globalCompositeOperation = "destination-in";
  octx.imageSmoothingQuality = "high";
  octx.drawImage(mask, pad, pad, mw, mh, 0, 0, w, h);
  return out;
}
