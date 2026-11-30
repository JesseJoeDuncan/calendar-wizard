import type { Calendar, Series, Title } from "../types/calendar";
import { computeAutoFitTitleText } from "./autoFitText";
import { computeGeometry } from "./calendarGeometry";
import { buildLayout } from "./layoutEngine";

function boxWidths(titles: Title[], series: Series[], calendar: Calendar): Map<string, number> {
  const geometry = computeGeometry(buildLayout(titles, series), calendar.theme.spacing);
  const widths = new Map<string, number>();
  for (const row of geometry.rows) for (const box of row.boxes) widths.set(box.titleId, box.w);
  return widths;
}

function sameBreaks(a: number[] | undefined, b: number[]): boolean {
  const x = a ?? [];
  return x.length === b.length && x.every((v, i) => v === b[i]);
}

export interface ReflowResult {
  titles: Title[];
  /** Cards whose width changed and whose title text was still exactly the automatic fit — re-fit to the new width. */
  refitIds: string[];
  /** Cards whose width changed but whose title text had been customized — left exactly as the user set it. */
  customizedIds: string[];
}

/**
 * When the film list changes, the layout engine re-flows the grid and some cards get wider or
 * narrower. Everything else about a card is stored per film and is untouched; the one thing tied to
 * the card's width is the one-time auto-fit of its title text. A card whose title text is still
 * EXACTLY what auto-fit produced at its old width has no user edits to lose, so it's re-fit to the
 * new width. Anything else (a hand-set size, per-word sizes, moved line breaks) is left alone and
 * reported back so the user can choose to re-fit it.
 */
export function reflowTitles(calendar: Calendar, nextTitles: Title[], nextSeries: Series[]): ReflowResult {
  const oldWidths = boxWidths(calendar.titles, calendar.series, calendar);
  const newWidths = boxWidths(nextTitles, nextSeries, calendar);
  const { fontFamily, wrapCharThreshold } = calendar.theme.cardText.title;
  const refitIds: string[] = [];
  const customizedIds: string[] = [];

  const titles = nextTitles.map((t) => {
    const ow = oldWidths.get(t.id);
    const nw = newWidths.get(t.id);
    const style = t.titleTextStyle;
    if (ow === undefined || nw === undefined || Math.abs(ow - nw) < 0.5) return t;
    if (!t.name || !style.fontSize) return t; // not fit yet — the editor's normal first-fit handles it

    const threshold = style.wrapCharThreshold ?? wrapCharThreshold;
    const oldFit = computeAutoFitTitleText(t.name, ow, threshold, fontFamily);
    const hasWordSizes = (style.wordSizes ?? []).some((v) => v !== undefined && v !== null);
    const untouched = !hasWordSizes && Math.abs(style.fontSize - oldFit.fontSize) < 0.2 && sameBreaks(style.manualLineBreaks, oldFit.manualLineBreaks);
    if (!untouched) {
      customizedIds.push(t.id);
      return t;
    }
    const newFit = computeAutoFitTitleText(t.name, nw, threshold, fontFamily);
    refitIds.push(t.id);
    return { ...t, titleTextStyle: { ...style, fontSize: newFit.fontSize, manualLineBreaks: newFit.manualLineBreaks } };
  });

  return { titles, refitIds, customizedIds };
}
