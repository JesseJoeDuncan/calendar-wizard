// Moore-neighbor boundary tracing (8-connected, Jacob's stopping criterion): a classic, simple
// algorithm for extracting the outline of a connected region in a binary raster. Used to turn a
// remove.bg cutout's alpha channel into a polygon we can animate as "marching ants" — we don't have
// polygon data for that path the way the manual lasso tool does, only the raster result.
const NEIGHBORS: [number, number][] = [
  [-1, 0],
  [-1, -1],
  [0, -1],
  [1, -1],
  [1, 0],
  [1, 1],
  [0, 1],
  [-1, 1],
];

function traceOne(bin: Uint8Array, w: number, h: number, startX: number, startY: number, visited: Uint8Array): [number, number][] {
  const contour: [number, number][] = [[startX, startY]];
  visited[startY * w + startX] = 1;

  let bx = startX;
  let by = startY;
  // The start pixel was found scanning left-to-right with an empty pixel to its left, so that's
  // where we "came from."
  let backDx = -1;
  let backDy = 0;

  for (let steps = 0; steps < w * h * 4; steps++) {
    const backIdx = NEIGHBORS.findIndex(([dx, dy]) => dx === backDx && dy === backDy);
    let found = false;
    for (let i = 1; i <= 8; i++) {
      const ni = (backIdx + i) % 8;
      const [dx, dy] = NEIGHBORS[ni];
      const nx = bx + dx;
      const ny = by + dy;
      if (nx >= 0 && nx < w && ny >= 0 && ny < h && bin[ny * w + nx]) {
        const [pdx, pdy] = NEIGHBORS[(ni + 7) % 8];
        backDx = -dx;
        backDy = -dy;
        void pdx;
        void pdy;
        bx = nx;
        by = ny;
        found = true;
        break;
      }
    }
    if (!found) break; // isolated single pixel
    visited[by * w + bx] = 1;
    if (bx === startX && by === startY) break;
    contour.push([bx, by]);
  }
  return contour;
}

export interface ContourOptions {
  /** Alpha (0-255) above which a pixel counts as foreground. */
  threshold?: number;
  /** Longest side of the downsampled grid the tracing runs on — kept small since this is a decorative overlay, not a precision mask. */
  maxDim?: number;
  /** Skip contours with fewer than this many points (noise specks). */
  minPoints?: number;
}

/** Traces the outer boundary of every distinct blob in `imageData`'s alpha channel, returning each as a flat [x,y,x,y,...] polygon in imageData's own pixel coordinates. */
export function traceAlphaContours(imageData: ImageData, opts: ContourOptions = {}): number[][] {
  const threshold = opts.threshold ?? 127;
  const maxDim = opts.maxDim ?? 240;
  const minPoints = opts.minPoints ?? 6;

  const { width: srcW, height: srcH, data } = imageData;
  const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
  const w = Math.max(1, Math.round(srcW * scale));
  const h = Math.max(1, Math.round(srcH * scale));

  const bin = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const sy = Math.min(srcH - 1, Math.floor(y / scale));
    for (let x = 0; x < w; x++) {
      const sx = Math.min(srcW - 1, Math.floor(x / scale));
      bin[y * w + x] = data[(sy * srcW + sx) * 4 + 3] > threshold ? 1 : 0;
    }
  }

  const visited = new Uint8Array(w * h);
  const contours: number[][] = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!bin[y * w + x] || visited[y * w + x]) continue;
      const isLeftEdge = x === 0 || !bin[y * w + x - 1];
      if (!isLeftEdge) continue;
      const points = traceOne(bin, w, h, x, y, visited);
      if (points.length < minPoints) continue;
      contours.push(points.flatMap(([px, py]) => [px / scale, py / scale]));
    }
  }
  return contours;
}
