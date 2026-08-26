import { Image as KonvaImage } from "react-konva";
import useImage from "use-image";
import type { AnniversaryBadgeElement } from "../../types/calendar";

interface Props {
  badge: AnniversaryBadgeElement;
  /** Card center — offsetX/offsetY are relative to this, same convention as CustomElementNode. */
  anchorX: number;
  anchorY: number;
}

/** A full-color anniversary seal graphic, anchored to the card center plus its own offset. */
export function AnniversaryBadgeNode({ badge, anchorX, anchorY }: Props) {
  const [img] = useImage(`/assets/special-elements/${badge.years}yr.png`, "anonymous");
  if (!badge.visible || !img) return null;

  const width = img.width * badge.scale;
  const height = img.height * badge.scale;

  return (
    <KonvaImage
      image={img}
      x={anchorX + badge.offsetX}
      y={anchorY + badge.offsetY}
      width={width}
      height={height}
      offsetX={width / 2}
      offsetY={height / 2}
      rotation={badge.rotation}
      shadowEnabled
      shadowColor="#000000"
      shadowBlur={8}
      shadowOffsetX={0}
      shadowOffsetY={2}
      shadowOpacity={badge.dropShadowOpacity}
      listening={false}
    />
  );
}
