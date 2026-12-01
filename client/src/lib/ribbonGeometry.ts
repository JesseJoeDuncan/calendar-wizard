import { measureTextWidth } from "./textMeasure";

export type RibbonSize = "short" | "long";

interface RibbonAsset {
  src: string;
  naturalW: number;
  naturalH: number;
  /** y (image px) of the horizontal crease where the ribbon's near flap meets the main strip — this must land exactly on the card's top edge. Measured directly from the source art's alpha channel. */
  topFoldY: number;
  /** x (image px) of the vertical crease where the ribbon's far flap meets the main strip — this must land exactly on the card's right edge. Measured directly from the source art's alpha channel. */
  rightFoldX: number;
  /** The main strip's centerline satisfies x - y = centerlineT (a constant-45°, NW-to-SE line) — also measured from the art. */
  centerlineT: number;
  /** Perpendicular thickness of the visible ribbon strip, in image px. */
  stripWidth: number;
}

// Every value below is a pixel measurement taken directly off the two source PNGs (see the
// alpha-channel scan used to derive them) — not an eyeballed guess. Both assets happen to share the
// same strip thickness and centerline; only their overall canvas size and fold positions differ,
// which is exactly what makes "long" reach further along the card's edges than "short" at the same scale.
export const RIBBON_ASSETS: Record<RibbonSize, RibbonAsset> = {
  short: { src: "/assets/special-elements/ribbon_short.png", naturalW: 1344, naturalH: 1346, topFoldY: 101, rightFoldX: 1242, centerlineT: 406, stripWidth: 490 },
  long: { src: "/assets/special-elements/ribbon_long.png", naturalW: 2004, naturalH: 2005, topFoldY: 103, rightFoldX: 1902, centerlineT: 406, stripWidth: 490 },
};

/** Fraction of a card's width the ribbon's strip thickness defaults to when first added. */
export const DEFAULT_RIBBON_STRIP_WIDTH_RATIO = 0.14;

export interface RibbonPlacement {
  /** Top-left position to draw the (naturalW*scale) x (naturalH*scale) ribbon image at, in the same coordinate space as the card box. */
  imgX: number;
  imgY: number;
  drawW: number;
  drawH: number;
  /** Center of the strip segment that actually crosses the card face — where the banner text goes. */
  textCenterX: number;
  textCenterY: number;
  /** Perpendicular thickness (px) of the strip at this scale, for sizing text height. */
  stripWidth: number;
}

export interface RibbonTextGeometry {
  /** Length (px) of strip between the two fold lines, available for text — a function of size/scale alone, independent of where the card actually sits. */
  textMaxLength: number;
  /** Perpendicular thickness (px) of the strip at this scale. */
  stripWidth: number;
}

/** The ribbon strip's text-relevant geometry — split out from computeRibbonPlacement because it depends only on size/scale, not on the card's position, so callers that just need to auto-fit text (RibbonEditor, as the user types) don't need a card box at all. */
export function computeRibbonTextGeometry(size: RibbonSize, scale: number): RibbonTextGeometry {
  const a = RIBBON_ASSETS[size];
  const k = a.rightFoldX - a.topFoldY - a.centerlineT;
  return { textMaxLength: scale * k * Math.SQRT2, stripWidth: a.stripWidth * scale };
}

/**
 * Places a corner ribbon so its inner folded edges land exactly on the card's top and right borders
 * at any scale, draping it over the top-right corner with the rest sitting in front of the card.
 *
 * Both fold points lie on the strip's centerline (x - y = centerlineT in the source art). Scaling by
 * S and translating so the top fold sits on y=cardTop and the right fold sits on x=cardRight reduces
 * to: both fold points end up exactly `S*k` away from the card's corner along each edge, where
 * `k = rightFoldX - topFoldY - centerlineT` is a fixed property of the asset. That makes the two fold
 * points, and everything derived from them (the text anchor and available length), independent of
 * card height and simple functions of scale alone.
 *
 * manualOffsetX/Y is a small user nudge (a few px) on top of the algorithmic placement, for the rare
 * case the automatic fold alignment reads a hair off — it shifts the ribbon and its text together.
 */
export function computeRibbonPlacement(cardX: number, cardY: number, cardW: number, size: RibbonSize, scale: number, manualOffsetX = 0, manualOffsetY = 0): RibbonPlacement {
  const a = RIBBON_ASSETS[size];
  const right = cardX + cardW + manualOffsetX;
  const top = cardY + manualOffsetY;
  const S = scale;
  const k = a.rightFoldX - a.topFoldY - a.centerlineT;

  return {
    imgX: right - a.rightFoldX * S,
    imgY: top - a.topFoldY * S,
    drawW: a.naturalW * S,
    drawH: a.naturalH * S,
    textCenterX: right - (S * k) / 2,
    textCenterY: top + (S * k) / 2,
    stripWidth: a.stripWidth * S,
  };
}

const REF_SIZE = 100;
const LENGTH_FILL_RATIO = 0.97; // only a hair of breathing room — auto-fit shouldn't shrink text until it's nearly at the folded ends

/** The rendered font size for a given "Text size" %, as a pure fraction of the strip's thickness — the sole driver at render time, with no length involvement, so a manually-raised slider can force text past the length-safe point (an explicit, deliberate override) instead of being silently capped. */
export function ribbonFontSizeFromFillPct(stripWidth: number, fillPct: number): number {
  return Math.max(1, stripWidth * (fillPct / 100));
}

/** The largest "Text size" % that keeps `text` from spilling past the ribbon's folded ends, at the current font. This is what RibbonEditor writes into textFillPct automatically as the user types (or changes font/size) — not enforced at render time, so the slider stays free to be pushed higher as a deliberate override. */
export function computeAutoRibbonTextFillPct(text: string, geom: RibbonTextGeometry, fontFamily: string): number {
  if (!text) return 100;
  const maxLength = geom.textMaxLength * LENGTH_FILL_RATIO;
  const measured = measureTextWidth(text, REF_SIZE, fontFamily, "bold") || 1;
  const fontSizeByLength = (maxLength / measured) * REF_SIZE;
  return Math.min(100, Math.max(1, (fontSizeByLength / geom.stripWidth) * 100));
}

/** Unit vector perpendicular to the ribbon's 45° length axis — the single "text position" slider moves along this. */
export const RIBBON_TEXT_PERP_X = -Math.SQRT1_2;
export const RIBBON_TEXT_PERP_Y = Math.SQRT1_2;

export interface RibbonLineLayout {
  /** Index into the ribbon's `lines`. */
  index: number;
  fontSize: number;
  /** Width of the rendered text including kerning (matches Konva's own measure). */
  width: number;
  /** Offset of this line's centre from the text block's centre, along the strip's thickness direction (px, before the 45° rotation). */
  centerY: number;
}

/**
 * Stacks the ribbon's non-empty lines across the strip: each line's centre sits `spacing` ×
 * (average of the neighbouring font sizes) from the previous one, and the whole block is centred on
 * the strip's centreline (before the single shared "Text position" nudge). Lines can have different
 * sizes, so spacing follows the sizes involved rather than a fixed pitch.
 */
export function layoutRibbonLines(lines: { text: string; fontFamily: string; kerning: number; fillPct: number }[], stripWidth: number, spacing: number): RibbonLineLayout[] {
  const shown = lines.map((l, index) => ({ l, index })).filter(({ l }) => l.text.trim().length > 0);
  if (shown.length === 0) return [];
  const sizes = shown.map(({ l }) => ribbonFontSizeFromFillPct(stripWidth, l.fillPct));
  const centers: number[] = [0];
  for (let k = 1; k < shown.length; k++) centers.push(centers[k - 1] + (spacing * (sizes[k - 1] + sizes[k])) / 2);
  const top = centers[0] - sizes[0] / 2;
  const bottom = centers[centers.length - 1] + sizes[sizes.length - 1] / 2;
  const mid = (top + bottom) / 2;
  return shown.map(({ l, index }, k) => ({
    index,
    fontSize: sizes[k],
    width: measureTextWidth(l.text, sizes[k], l.fontFamily, "bold") + l.kerning * l.text.length,
    centerY: centers[k] - mid,
  }));
}
