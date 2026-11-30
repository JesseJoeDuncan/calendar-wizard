import type { Title } from "../types/calendar";
import { DEFAULT_DATE_STYLE, DEFAULT_RATING_STYLE, DEFAULT_RUNTIME_STYLE } from "./calendarGeometry";

/** A brand-new film card with every per-title setting at its default — used by the start page and by "Add film" in the editor. */
export function makeCalendarTitle(init: { id: string; name: string; date: string; tmdbId?: number; seriesId?: string }): Title {
  return {
    id: init.id,
    tmdbId: init.tmdbId,
    name: init.name,
    date: init.date,
    mpaRating: "NR",
    ratingVisible: false,
    imageVisible: true,
    titleVisible: true,
    dateVisible: true,
    runtimeVisible: true,
    // fontSize 0 is the "not yet auto-fit" sentinel — the editor computes a real size once it
    // knows this title's actual box width.
    titleTextStyle: { fontSize: 0, kerning: 0, lineSpacing: 1.08, justify: "left", dropShadowOpacity: 0.6, offsetX: 0, offsetY: 0 },
    runtimeStyle: { ...DEFAULT_RUNTIME_STYLE },
    ratingStyle: { ...DEFAULT_RATING_STYLE },
    dateStyle: { ...DEFAULT_DATE_STYLE },
    dateOffsetX: 0,
    dateOffsetY: 0,
    specialElements: [],
    customElements: [],
    seriesId: init.seriesId,
  };
}
