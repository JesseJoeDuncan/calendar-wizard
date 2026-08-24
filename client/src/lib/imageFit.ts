export interface ImageDrawRect {
  /** Center point (stage coordinates) — the node's Konva x/y, paired with offsetX/offsetY below so rotation happens around the image's own center. */
  centerX: number;
  centerY: number;
  /** Local (pre-rotation) draw size. */
  width: number;
  height: number;
  offsetX: number;
  offsetY: number;
  rotation: number;
  scaleX: number;
  scaleY: number;
}

interface ComputeImageDrawRectArgs {
  boxX: number;
  boxY: number;
  boxW: number;
  boxH: number;
  imgW: number;
  imgH: number;
  scale: number;
  userOffsetX: number;
  userOffsetY: number;
  /** Degrees, any value. */
  rotation: number;
  flipHorizontal: boolean;
  flipVertical: boolean;
}

/**
 * Cover-fit an image over a box, accounting for an arbitrary rotation angle and/or flip. Rotating
 * the image (rather than the box) means the image's bounding box — measured in the box's own axes
 * — grows to `boxW*|cos|+boxH*|sin|` by `boxW*|sin|+boxH*|cos|` (the standard rotated-rectangle
 * bounding-box formula). Scaling so the image covers THAT expanded footprint, instead of just
 * boxW×boxH, is what keeps the box fully covered at any angle instead of only at 0/90/180/270.
 */
export function computeImageDrawRect({ boxX, boxY, boxW, boxH, imgW, imgH, scale, userOffsetX, userOffsetY, rotation, flipHorizontal, flipVertical }: ComputeImageDrawRectArgs): ImageDrawRect {
  const rad = (rotation * Math.PI) / 180;
  const cos = Math.abs(Math.cos(rad));
  const sin = Math.abs(Math.sin(rad));
  const targetW = boxW * cos + boxH * sin;
  const targetH = boxW * sin + boxH * cos;
  const cover = Math.max(targetW / imgW, targetH / imgH) * scale;
  const width = imgW * cover;
  const height = imgH * cover;
  return {
    centerX: boxX + boxW / 2 + userOffsetX,
    centerY: boxY + boxH / 2 + userOffsetY,
    width,
    height,
    offsetX: width / 2,
    offsetY: height / 2,
    rotation,
    scaleX: flipHorizontal ? -1 : 1,
    scaleY: flipVertical ? -1 : 1,
  };
}
