import type { RibbonElement, RibbonLinked, RibbonTextLine } from "../types/calendar";
import { computeAutoRibbonTextFillPct, computeRibbonTextGeometry } from "./ribbonGeometry";

export const RIBBON_MAX_LINES = 3;
export const DEFAULT_RIBBON_LINE_SPACING = 1;
export const DEFAULT_RIBBON_FONT = "Futura Wizard Condensed";
export const DEFAULT_RIBBON_COLOR = "#b7202f";
export const DEFAULT_RIBBON_TEXT_COLOR = "#ffffff";

/**
 * Which formatting options start out matched across lines. Colour and kerning usually stay the same
 * from line to line; font and size are what people vary (a small top line over a big one), so those
 * start independent. Every option can be flipped per ribbon.
 */
export const DEFAULT_RIBBON_LINKED: RibbonLinked = { fontFamily: false, color: true, kerning: true, fillPct: false };

export function makeRibbonLine(partial: Partial<RibbonTextLine> = {}): RibbonTextLine {
  return { text: "", fontFamily: DEFAULT_RIBBON_FONT, color: DEFAULT_RIBBON_TEXT_COLOR, kerning: 0, fillPct: 85, ...partial };
}

/**
 * Ribbons saved before multi-line support kept a single text's settings on the ribbon itself
 * (text, textColor, textFontFamily, textKerning, textFillPct). This returns the current shape:
 * those become the one line, and a single-line ribbon renders exactly as it always did. Already-
 * current ribbons pass through with any missing field defaulted. Safe to call on every load/render.
 */
export function migrateRibbon(raw: RibbonElement): RibbonElement {
  const legacy = raw as unknown as { text?: string; textColor?: string; textFontFamily?: string; textKerning?: number; textFillPct?: number };
  const lines: RibbonTextLine[] =
    Array.isArray(raw.lines) && raw.lines.length > 0
      ? raw.lines.slice(0, RIBBON_MAX_LINES).map((l) => makeRibbonLine(l))
      : [makeRibbonLine({ text: legacy.text ?? "", color: legacy.textColor ?? DEFAULT_RIBBON_TEXT_COLOR, fontFamily: legacy.textFontFamily ?? DEFAULT_RIBBON_FONT, kerning: legacy.textKerning ?? 0, fillPct: legacy.textFillPct ?? 85 })];
  const { text: _t, textColor: _c, textFontFamily: _f, textKerning: _k, textFillPct: _p, linkLines: _l, ...rest } = raw as unknown as Record<string, unknown>;
  void _t; void _c; void _f; void _k; void _p; void _l;
  return {
    ...(rest as unknown as RibbonElement),
    offsetX: raw.offsetX ?? 0,
    offsetY: raw.offsetY ?? 0,
    textOffset: raw.textOffset ?? 0,
    lines,
    lineSpacing: raw.lineSpacing ?? DEFAULT_RIBBON_LINE_SPACING,
    linked: { ...DEFAULT_RIBBON_LINKED, ...(raw.linked ?? {}) },
  };
}

/**
 * The largest "Text size" % each line can have so that `lineCount` equal-sized lines, `spacing`
 * apart, still fit the strip's thickness (with a little margin once there's more than one line).
 * A lone line may use the whole strip, as it always could.
 */
export function ribbonLineHeightCapPct(lineCount: number, spacing: number): number {
  const n = Math.max(1, lineCount);
  const blockFill = n === 1 ? 1 : 0.92;
  return (100 * blockFill) / (1 + (n - 1) * spacing);
}

/** The size that makes `line` just fit the ribbon's length without the stack outgrowing the strip's thickness. */
export function autoRibbonLinePct(line: RibbonTextLine, ribbon: Pick<RibbonElement, "size" | "scale">, lineCount: number, spacing: number): number {
  const cap = ribbonLineHeightCapPct(lineCount, spacing);
  const pct = line.text ? Math.min(cap, computeAutoRibbonTextFillPct(line.text, computeRibbonTextGeometry(ribbon.size, ribbon.scale), line.fontFamily)) : cap;
  return Math.floor(pct * 10) / 10; // tidy to 0.1; rounding down keeps "just fits" true
}
