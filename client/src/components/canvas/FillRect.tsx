import { Group, Image as KonvaImage, Rect } from "react-konva";
import useImage from "use-image";
import { computeImageDrawRect } from "../../lib/imageFit";
import { proxiedImageUrl } from "../../lib/imageProxy";
import { roundedRectPath } from "../../lib/roundedRectPath";
import type { FillStyle } from "../../types/calendar";

interface Props {
  fill: FillStyle;
  x: number;
  y: number;
  w: number;
  h: number;
  cornerRadius?: number | [number, number, number, number];
  /** False (default) so clicks pass through to the stage, letting empty-area clicks deselect. */
  listening?: boolean;
  shadowEnabled?: boolean;
  shadowColor?: string;
  shadowBlur?: number;
  shadowOpacity?: number;
  shadowOffsetX?: number;
  shadowOffsetY?: number;
}

/** Renders a color/gradient/image FillStyle as a plain rect (or cover-fit image) covering the given area. */
export function FillRect({ fill, x, y, w, h, cornerRadius, listening = false, shadowEnabled, shadowColor, shadowBlur, shadowOpacity, shadowOffsetX, shadowOffsetY }: Props) {
  const shadowProps = { shadowEnabled, shadowColor, shadowBlur, shadowOpacity, shadowOffsetX, shadowOffsetY };
  // Guards against a stale color/gradient hex lingering in `value` right after switching fill
  // types — a bare hex string isn't a fetchable image source.
  const hasImageSrc = fill.type === "image" && !!fill.value && !/^#[0-9a-fA-F]{3,8}$/.test(fill.value);
  const [img] = useImage(hasImageSrc ? proxiedImageUrl(fill.value) : "", "anonymous");

  if (fill.type === "image") {
    const drawImg = img
      ? computeImageDrawRect({
          boxX: x,
          boxY: y,
          boxW: w,
          boxH: h,
          imgW: img.width,
          imgH: img.height,
          scale: fill.imageScale ?? 1,
          userOffsetX: fill.imageOffsetX ?? 0,
          userOffsetY: fill.imageOffsetY ?? 0,
          rotation: fill.imageRotation ?? 0,
          flipHorizontal: fill.imageFlipHorizontal ?? false,
          flipVertical: fill.imageFlipVertical ?? false,
        })
      : null;
    const radii: [number, number, number, number] = Array.isArray(cornerRadius) ? cornerRadius : [cornerRadius ?? 0, cornerRadius ?? 0, cornerRadius ?? 0, cornerRadius ?? 0];
    return (
      <>
        {/* Shadow caster, same technique as a movie card: an opaque rect the visible (clipped)
            content below fully covers, so only its shadow — falling outside the rounded rect — shows. */}
        <Rect x={x} y={y} width={w} height={h} cornerRadius={cornerRadius} fill="#000000" listening={false} {...shadowProps} />
        <Group clipFunc={(ctx) => roundedRectPath(ctx, x, y, w, h, radii)} listening={listening}>
          <Rect x={x} y={y} width={w} height={h} fill="#3a3a3a" listening={false} />
          {drawImg && img && (
            <KonvaImage
              image={img}
              x={drawImg.centerX}
              y={drawImg.centerY}
              width={drawImg.width}
              height={drawImg.height}
              offsetX={drawImg.offsetX}
              offsetY={drawImg.offsetY}
              rotation={drawImg.rotation}
              scaleX={drawImg.scaleX}
              scaleY={drawImg.scaleY}
              listening={false}
            />
          )}
        </Group>
      </>
    );
  }
  if (fill.type === "gradient") {
    // Project the rect's half-extents onto the angle's direction to get a start/end pair that
    // spans exactly to the rect's own bounding edges at that angle, same idea as the rotated-image
    // cover-fit math in lib/imageFit.ts.
    const rad = ((fill.gradientAngle ?? 45) * Math.PI) / 180;
    const dx = Math.cos(rad);
    const dy = Math.sin(rad);
    const cx = w / 2;
    const cy = h / 2;
    const halfLen = Math.abs(dx) * cx + Math.abs(dy) * cy;
    return (
      <Rect
        x={x}
        y={y}
        width={w}
        height={h}
        cornerRadius={cornerRadius}
        listening={listening}
        fillLinearGradientStartPoint={{ x: cx - dx * halfLen, y: cy - dy * halfLen }}
        fillLinearGradientEndPoint={{ x: cx + dx * halfLen, y: cy + dy * halfLen }}
        fillLinearGradientColorStops={[0, fill.value, 1, fill.value2 || fill.value]}
        {...shadowProps}
      />
    );
  }
  return <Rect x={x} y={y} width={w} height={h} cornerRadius={cornerRadius} listening={listening} fill={fill.value} {...shadowProps} />;
}
