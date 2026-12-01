import { useMemo } from "react";
import { Image as KonvaImage } from "react-konva";
import useImage from "use-image";
import { featherImage } from "../../lib/cutoutFeather";
import { computeImageDrawRect } from "../../lib/imageFit";
import { proxiedImageUrl } from "../../lib/imageProxy";
import type { BoxGeometry } from "../../lib/calendarGeometry";
import type { CutoutElement, ImageState } from "../../types/calendar";

interface Props {
  cutout: CutoutElement;
  /** The card's own base image state — the cutout has no transform of its own, it always tracks this one directly (see types/calendar.ts's CutoutElement doc comment). */
  image: ImageState | undefined;
  geometry: BoxGeometry;
}

/** Renders a subject cutout at the exact same position/scale/rotation as the card's own base image, since it's a masked crop of that same photo. */
export function CutoutElementNode({ cutout, image, geometry }: Props) {
  const [img] = useImage(proxiedImageUrl(cutout.imageUrl), "anonymous");
  const { x, y, w, h } = geometry;
  const feather = cutout.feather ?? 0;
  // The fade is set in card pixels; the feathering works in the cut-out's own pixels, so convert using how big the image is drawn.
  const pxPerImagePx = img && image ? computeImageDrawRect({ boxX: x, boxY: y, boxW: w, boxH: h, imgW: img.width, imgH: img.height, scale: image.scale, userOffsetX: 0, userOffsetY: 0, rotation: image.rotation, flipHorizontal: false, flipVertical: false }).width / img.width : 1;
  const featherPx = feather / pxPerImagePx;
  const source = useMemo(() => (img ? featherImage(img, Math.round(featherPx * 4) / 4) : null), [img, featherPx]);
  if (!cutout.visible || !img || !image || !source) return null;

  const drawRect = computeImageDrawRect({
    boxX: x,
    boxY: y,
    boxW: w,
    boxH: h,
    imgW: img.width,
    imgH: img.height,
    scale: image.scale,
    userOffsetX: image.offsetX,
    userOffsetY: image.offsetY,
    rotation: image.rotation,
    flipHorizontal: image.flipHorizontal,
    flipVertical: image.flipVertical,
  });

  return (
    <KonvaImage
      image={source as CanvasImageSource}
      x={drawRect.centerX}
      y={drawRect.centerY}
      width={drawRect.width}
      height={drawRect.height}
      offsetX={drawRect.offsetX}
      offsetY={drawRect.offsetY}
      rotation={drawRect.rotation}
      scaleX={drawRect.scaleX}
      scaleY={drawRect.scaleY}
      opacity={cutout.opacity}
      listening={false}
    />
  );
}
