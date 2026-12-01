import { useEffect, useState, useSyncExternalStore } from "react";
import { GOOGLE_FONTS, type GoogleFont } from "./googleFonts";
import type { Calendar } from "../types/calendar";
import { migrateRibbon } from "./ribbonLines";

/** The three fonts bundled with the app itself (see fonts.css) — always available, listed first in every picker. */
export const BUILTIN_FONTS = ["Futura Wizard", "Futura Wizard Condensed", "Market Deco"];

const googleByFamily = new Map<string, GoogleFont>(GOOGLE_FONTS.map((f) => [f.family, f]));

export function getGoogleFont(family: string): GoogleFont | undefined {
  return googleByFamily.get(family);
}

// --- full-font loading -------------------------------------------------------------------------
// Konva draws text to a <canvas>, which never triggers a webfont download on its own and doesn't
// redraw when a font finishes loading. So fonts are loaded explicitly (FontFace API) and every load
// bumps `epoch`, which the canvases use as a React key to rebuild their text with correct metrics.

const loading = new Map<string, Promise<void>>();
const loaded = new Set<string>();
let epoch = 0;
const listeners = new Set<() => void>();

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

function bump() {
  epoch++;
  listeners.forEach((l) => l());
}

/** True when `family` is ready to draw with (built-ins are handled by useFontsLoaded, so they count as ready here). */
export function isFontLoaded(family: string): boolean {
  return !googleByFamily.has(family) || loaded.has(family);
}

export function ensureFontLoaded(family: string): Promise<void> {
  const font = googleByFamily.get(family);
  if (!font || loaded.has(family)) return Promise.resolve();
  const existing = loading.get(family);
  if (existing) return existing;

  const promise = Promise.all(
    font.faces.map(([file, weight]) => {
      const face = new FontFace(font.family, `url("/assets/fonts/google/${file}") format("woff2")`, { weight, display: "swap" });
      document.fonts.add(face);
      return face.load();
    })
  )
    .then(() => {
      loaded.add(family);
      bump();
    })
    .catch((err) => {
      // Leave it unloaded (the browser falls back to a default font) but don't retry in a loop.
      console.warn(`Couldn't load font "${family}"`, err);
    });
  loading.set(family, promise);
  return promise;
}

/** Subscribes to "a font finished loading" — use as a React key to force canvas text to rebuild. */
export function useFontEpoch(): number {
  return useSyncExternalStore(subscribe, () => epoch);
}

/**
 * Loads every given family and reports (a) the font epoch, and (b) whether the initial set has
 * finished loading. `ready` latches true — a font picked later swaps in via the epoch instead of
 * hiding the canvas again.
 */
export function useEnsureFonts(families: string[]): { epoch: number; ready: boolean } {
  const currentEpoch = useFontEpoch();
  const key = families.join("|");
  const [ready, setReady] = useState(() => families.every(isFontLoaded));

  useEffect(() => {
    let cancelled = false;
    Promise.all(families.map(ensureFontLoaded)).then(() => {
      if (!cancelled) setReady(true);
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return { epoch: currentEpoch, ready };
}

/** Every font family a calendar's rendered text can use — i.e. what must be loaded before the canvas is drawn. */
export function collectCalendarFonts(calendar: Calendar): string[] {
  const set = new Set<string>();
  const add = (f: string | undefined) => {
    if (f) set.add(f);
  };
  const { cardText, headerFooter } = calendar.theme;
  add(cardText.date.fontFamily);
  add(cardText.title.fontFamily);
  add(cardText.runtime.fontFamily);
  add(cardText.seriesTag.fontFamily);
  headerFooter.customElements?.forEach((e) => add(e.fontFamily));
  calendar.series.forEach((s) => add(s.bandStyle.fontFamily));
  calendar.titles.forEach((t) => {
    t.customElements?.forEach((e) => add(e.fontFamily));
    t.specialElements?.forEach((e) => {
      if (e.kind === "ribbon") migrateRibbon(e).lines.forEach((l) => add(l.fontFamily));
    });
  });
  return [...set].filter((f) => googleByFamily.has(f)).sort();
}

// --- dropdown previews -------------------------------------------------------------------------
// Each family also has a tiny "preview" woff2 containing only the glyphs of its own name, so the
// picker can show every name in its own typeface without downloading ~770 full fonts.

const previewLoading = new Map<string, Promise<void>>();
const previewLoaded = new Set<string>();

export function previewFamilyName(font: GoogleFont): string {
  return `cwp-${font.id}`;
}

export function isPreviewLoaded(font: GoogleFont): boolean {
  return previewLoaded.has(font.id);
}

export function ensurePreviewLoaded(font: GoogleFont): Promise<void> {
  if (previewLoaded.has(font.id)) return Promise.resolve();
  const existing = previewLoading.get(font.id);
  if (existing) return existing;
  const face = new FontFace(previewFamilyName(font), `url("/assets/fonts/google-preview/${font.id}.woff2") format("woff2")`, { display: "swap" });
  document.fonts.add(face);
  const promise = face
    .load()
    .then(() => {
      previewLoaded.add(font.id);
    })
    .catch(() => {});
  previewLoading.set(font.id, promise);
  return promise;
}
