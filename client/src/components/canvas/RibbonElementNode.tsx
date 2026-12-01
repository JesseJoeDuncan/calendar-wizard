import type Konva from "konva";
import { useEffect, useRef } from "react";
import { Group, Image as KonvaImage, Text } from "react-konva";
import useImage from "use-image";
import { makeColorizeFilter } from "../../lib/colorizeFilter";
import { useCacheOptions } from "../../lib/exportRenderContext";
import { computeRibbonPlacement, layoutRibbonLines, RIBBON_ASSETS, RIBBON_TEXT_PERP_X, RIBBON_TEXT_PERP_Y } from "../../lib/ribbonGeometry";
import { migrateRibbon } from "../../lib/ribbonLines";
import type { RibbonElement } from "../../types/calendar";

interface Props {
  ribbon: RibbonElement;
  boxX: number;
  boxY: number;
  boxW: number;
}

/**
 * A corner ribbon banner — unclipped and drawn in front of the entire card (see TitleBoxNode, which
 * renders this outside the card's clipped content group), draped over the top-right corner so its
 * folded ends meet the card's own top and right borders exactly (lib/ribbonGeometry.ts).
 */
export function RibbonElementNode({ ribbon: rawRibbon, boxX, boxY, boxW }: Props) {
  const ribbon = migrateRibbon(rawRibbon); // tolerate a ribbon still in the old single-text shape
  const [img] = useImage(RIBBON_ASSETS[ribbon.size].src, "anonymous");
  const imgRef = useRef<Konva.Image>(null);
  const cacheOptions = useCacheOptions();
  const cacheRatio = cacheOptions?.pixelRatio;

  useEffect(() => {
    const node = imgRef.current;
    if (!node || !img) return;
    // .cache() snapshots the node's rendered bitmap at its CURRENT width/height — since those change
    // with scale, the cache (and therefore the filtered/colorized bitmap) has to be retaken whenever
    // scale changes too, or the ribbon keeps rendering at its old size while only its position moves.
    node.cache(cacheOptions);
    node.filters([makeColorizeFilter(ribbon.color)]);
    node.getLayer()?.batchDraw();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [img, ribbon.color, ribbon.size, ribbon.scale, cacheRatio]);

  if (!ribbon.visible || !img) return null;

  const placement = computeRibbonPlacement(boxX, boxY, boxW, ribbon.size, ribbon.scale, ribbon.offsetX, ribbon.offsetY);
  // Lines are stacked across the strip's thickness, centred on its centreline, then the whole block is
  // rotated 45° to lie along the ribbon. Text keeps exactly the case it was typed in.
  const layout = layoutRibbonLines(ribbon.lines, placement.stripWidth, ribbon.lineSpacing);

  return (
    <>
      <KonvaImage ref={imgRef} image={img} x={placement.imgX} y={placement.imgY} width={placement.drawW} height={placement.drawH} listening={false} />
      {layout.length > 0 && (
        <Group x={placement.textCenterX + ribbon.textOffset * RIBBON_TEXT_PERP_X} y={placement.textCenterY + ribbon.textOffset * RIBBON_TEXT_PERP_Y} rotation={45} listening={false}>
          {layout.map((l) => {
            const line = ribbon.lines[l.index];
            return (
              <Text
                key={l.index}
                x={0}
                y={l.centerY}
                text={line.text}
                fontFamily={line.fontFamily}
                fontStyle="bold"
                fontSize={l.fontSize}
                fill={line.color}
                letterSpacing={line.kerning}
                wrap="none"
                offsetX={l.width / 2}
                offsetY={l.fontSize / 2}
                listening={false}
              />
            );
          })}
        </Group>
      )}
    </>
  );
}
