import { Image as KonvaImage } from "react-konva";
import useImage from "use-image";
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
  if (!cutout.visible || !img || !image) return null;

  const { x, y, w, h } = geometry;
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
      image={img}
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
