import type { SeriesBandStyle, SeriesTagDefaults } from "../types/calendar";

/** Fallbacks for a series whose bandStyle predates these options (or leaves them unset) — all "off", so older calendars look unchanged. */
export const SERIES_TEXT_EFFECT_FALLBACKS = {
  dropShadowColor: "#000000",
  dropShadowBlur: 5,
  dropShadowOpacity: 0,
  dropShadowOffsetX: 2,
  dropShadowOffsetY: 2,
  outlineColor: "#000000",
  outlineWidth: 0,
  glowColor: "#00e5ff",
  glowSize: 0,
  glowOpacity: 1,
} as const;

/** The text-effect fields a newly created series copies from the theme's series-tag defaults (each series then stays independently editable). */
export function seedSeriesTextEffects(d: SeriesTagDefaults): Pick<
  SeriesBandStyle,
  "uppercase" | "dropShadowColor" | "dropShadowBlur" | "dropShadowOpacity" | "dropShadowOffsetX" | "dropShadowOffsetY" | "outlineColor" | "outlineWidth" | "glowColor" | "glowSize" | "glowOpacity"
> {
  return {
    uppercase: d.uppercase,
    dropShadowColor: d.dropShadowColor,
    dropShadowBlur: d.dropShadowBlur,
    dropShadowOpacity: d.dropShadowOpacity,
    dropShadowOffsetX: d.dropShadowOffsetX,
    dropShadowOffsetY: d.dropShadowOffsetY,
    outlineColor: d.outlineColor,
    outlineWidth: d.outlineWidth,
    glowColor: d.glowColor,
    glowSize: d.glowSize,
    glowOpacity: d.glowOpacity,
  };
}
