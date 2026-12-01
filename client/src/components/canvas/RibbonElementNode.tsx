import type Konva from "konva";
import { useEffect, useRef } from "react";
import { Image as KonvaImage, Text } from "react-konva";
import useImage from "use-image";
import { makeColorizeFilter } from "../../lib/colorizeFilter";
import { useCacheOptions } from "../../lib/exportRenderContext";
import { computeRibbonPlacement, ribbonFontSizeFromFillPct, RIBBON_ASSETS, RIBBON_TEXT_PERP_X, RIBBON_TEXT_PERP_Y } from "../../lib/ribbonGeometry";
import { measureTextWidth } from "../../lib/textMeasure";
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
export function RibbonElementNode({ ribbon, boxX, boxY, boxW }: Props) {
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
  const fontSize = ribbonFontSizeFromFillPct(placement.stripWidth, ribbon.textFillPct);
  const displayText = ribbon.text; // case is kept exactly as typed
  // Matches Konva's own _getTextWidth formula (measureText + letterSpacing*length) so the manual
  // centering below stays accurate at any kerning value.
  const textWidth = fontSize ? measureTextWidth(displayText, fontSize, ribbon.textFontFamily, "bold") + ribbon.textKerning * displayText.length : 0;

  return (
    <>
      <KonvaImage ref={imgRef} image={img} x={placement.imgX} y={placement.imgY} width={placement.drawW} height={placement.drawH} listening={false} />
      {ribbon.text && fontSize > 0 && (
        <Text
          x={placement.textCenterX + ribbon.textOffset * RIBBON_TEXT_PERP_X}
          y={placement.textCenterY + ribbon.textOffset * RIBBON_TEXT_PERP_Y}
          text={displayText}
          fontFamily={ribbon.textFontFamily}
          fontStyle="bold"
          fontSize={fontSize}
          fill={ribbon.textColor}
          letterSpacing={ribbon.textKerning}
          wrap="none"
          offsetX={textWidth / 2}
          offsetY={fontSize / 2}
          rotation={45}
          listening={false}
        />
      )}
    </>
  );
}
