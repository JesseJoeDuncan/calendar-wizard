import { createContext, useContext, useEffect } from "react";

/**
 * Set by the off-screen ExportStage (and by nothing else) so the scene can render itself at export
 * quality: it tells nodes the resolution the final canvas will be drawn at, which is what makes
 * the output genuinely sharp rather than a screen-resolution render scaled up.
 */
export interface ExportRender {
  /** Load TMDB photos at full size instead of the editor's 1280px working copies. */
  hiResPhotos: boolean;
  /** Pixel ratio of the export (dpi / 100). Cached bitmaps (tinted logos, ribbons…) are rebuilt at this resolution. */
  cachePixelRatio: number;
  /** Registers an image that's loading; the returned function reports it finished. The stage waits for all of them before it's "ready". */
  trackLoad: () => () => void;
}

export const ExportRenderContext = createContext<ExportRender | null>(null);

export function useExportRender(): ExportRender | null {
  return useContext(ExportRenderContext);
}

/** The Konva `cache()` options for the current render: export resolution during export, Konva's default (screen) otherwise. */
export function useCacheOptions(): { pixelRatio: number } | undefined {
  const ctx = useContext(ExportRenderContext);
  return ctx ? { pixelRatio: ctx.cachePixelRatio } : undefined;
}

const TMDB_SIZED = /^(https:\/\/image\.tmdb\.org\/t\/p\/)(?:w|h)\d+(\/.+)$/;

/**
 * TMDB serves each image at fixed sizes; the app stores the 1280px (backdrop) / 780px (poster)
 * working copy. Swapping the size segment for "original" gives the full-resolution file for the
 * same image, with the same aspect ratio — so card framing is identical, just sharper.
 */
export function hiResPhotoUrl(url: string | undefined | null): string | undefined {
  if (!url) return undefined;
  const m = TMDB_SIZED.exec(url);
  return m ? `${m[1]}original${m[2]}` : url;
}

/** Reports an <img>'s loading state to the export stage so exports wait for full-size photos. `active` should be false when there's no URL (use-image reports "loading" forever for an empty one). */
export function useTrackImageLoad(status: string, active: boolean) {
  const ctx = useContext(ExportRenderContext);
  useEffect(() => {
    if (!ctx || !active || status !== "loading") return;
    return ctx.trackLoad();
  }, [ctx, active, status]);
}
