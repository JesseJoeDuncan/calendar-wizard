import { nextId } from "./draftTypes";
import { DEFAULT_RIBBON_STRIP_WIDTH_RATIO, RIBBON_ASSETS } from "./ribbonGeometry";
import type { AnniversaryBadgeElement, CutoutElement, RibbonElement } from "../types/calendar";
import { DEFAULT_RIBBON_COLOR, DEFAULT_RIBBON_LINE_SPACING, DEFAULT_RIBBON_LINKED, makeRibbonLine } from "./ribbonLines";

const FALLBACK_BOX_W = 240;
const FALLBACK_BOX_H = 340;

// Measured off the bundled badge artwork — every "${n}yr.png" shares this template size.
const ANNIVERSARY_BADGE_NATURAL_W = 608;
const ANNIVERSARY_BADGE_NATURAL_H = 533;

export function makeRibbonElement(boxWidth: number | null): RibbonElement {
  const w = boxWidth ?? FALLBACK_BOX_W;
  const size = "short" as const;
  const scale = (w * DEFAULT_RIBBON_STRIP_WIDTH_RATIO) / RIBBON_ASSETS[size].stripWidth;
  return {
    id: nextId("special"),
    kind: "ribbon",
    visible: true,
    size,
    color: DEFAULT_RIBBON_COLOR,
    scale,
    offsetX: 0,
    offsetY: 0,
    lines: [makeRibbonLine()],
    lineSpacing: DEFAULT_RIBBON_LINE_SPACING,
    linked: { ...DEFAULT_RIBBON_LINKED },
    textOffset: 0,
  };
}

/** Seeds a badge near the card's upper-right corner, its edge margins matching the date text's own margins from the card. */
export function makeAnniversaryBadgeElement(boxWidth: number | null, boxHeight: number | null, dateMarginX: number, dateMarginY: number): AnniversaryBadgeElement {
  const w = boxWidth ?? FALLBACK_BOX_W;
  const h = boxHeight ?? FALLBACK_BOX_H;
  const scale = 0.1;
  const targetW = ANNIVERSARY_BADGE_NATURAL_W * scale;
  const targetH = ANNIVERSARY_BADGE_NATURAL_H * scale;
  return {
    id: nextId("special"),
    kind: "badge",
    visible: true,
    years: 5,
    offsetX: w / 2 - dateMarginX - targetW / 2,
    offsetY: -(h / 2 - dateMarginY - targetH / 2),
    rotation: 0,
    scale,
    dropShadowOpacity: 0.4,
  };
}

export function makeCutoutElement(imageUrl: string): CutoutElement {
  return {
    id: nextId("special"),
    kind: "cutout",
    visible: true,
    imageUrl,
    opacity: 1,
    feather: 0,
    occludeDate: true,
    occludeTitle: false,
  };
}
