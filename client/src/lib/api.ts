import type { Calendar, CalendarSummary, ImageCandidate, MpaRating, Season } from "../types/calendar";
import type { CutoutRegion } from "./cutoutCompositing";

async function json<T>(resPromise: Promise<Response>): Promise<T> {
  const res = await resPromise;
  if (!res.ok) throw new Error(`Request failed: ${res.status}`);
  return res.json() as Promise<T>;
}

export interface TmdbSearchResult {
  id: number;
  title: string;
  releaseYear: string | null;
  posterUrl: string | null;
}

export interface TmdbMovieDetail {
  id: number;
  title: string;
  runtimeMinutes: number | null;
  mpaRating: MpaRating;
  backdrops: ImageCandidate[];
  posters: ImageCandidate[];
}

export const api = {
  searchMovies: (query: string, signal?: AbortSignal) => json<{ results: TmdbSearchResult[] }>(fetch(`/api/tmdb/search?q=${encodeURIComponent(query)}`, { signal })),

  randomMovies: (count: number) => json<{ results: TmdbSearchResult[] }>(fetch(`/api/tmdb/random?count=${count}`)),

  getImageSizes: (id: number, paths: string[]) => json<{ sizes: Record<string, [number, number]> }>(fetch(`/api/tmdb/movie/${id}/image-sizes?paths=${encodeURIComponent(paths.join(","))}`)),
  getMovieDetail: (id: number) => json<TmdbMovieDetail>(fetch(`/api/tmdb/movie/${id}`)),

  listCalendars: () => json<{ calendars: CalendarSummary[] }>(fetch("/api/calendars")),

  getCalendar: (id: string) => json<Calendar>(fetch(`/api/calendars/${id}`)),

  createCalendar: (season: Season, year: number, customSeasonLabel?: string) =>
    json<Calendar>(
      fetch("/api/calendars", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ season, year, customSeasonLabel }),
      })
    ),

  saveCalendar: (calendar: Calendar) =>
    json<Calendar>(
      fetch(`/api/calendars/${calendar.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(calendar),
      })
    ),

  deleteCalendar: async (id: string) => {
    const res = await fetch(`/api/calendars/${id}`, { method: "DELETE" });
    if (!res.ok) throw new Error(`Request failed: ${res.status}`);
  },

  uploadImage: (file: File) => {
    const form = new FormData();
    form.append("image", file);
    return json<{ url: string }>(fetch("/api/images/upload", { method: "POST", body: form }));
  },

  // Dormant while cutout functionality is on hold — kept so it's ready to wire back in later.
  cutoutFromUrl: (url: string) =>
    json<{ cutoutUrl: string }>(
      fetch("/api/cutout/from-url", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url }),
      })
    ),

  cutoutFromUpload: (file: File) => {
    const form = new FormData();
    form.append("image", file);
    return json<{ cutoutUrl: string }>(fetch("/api/cutout/from-upload", { method: "POST", body: form }));
  },

  rankImagesForCutout: (candidates: { url: string }[], titleName: string) =>
    json<{ bestIndex: number | null; reason: string | null }>(
      fetch("/api/vision/rank-images", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ candidates, titleName }),
      })
    ),

  // Subject Cut-out special element's "Auto Cut-out" button.
  getRemoveBgUsage: () => json<RemoveBgUsage>(fetch("/api/cutout/usage")),

  autoCutout: (url: string) =>
    json<{ cutoutUrl: string; usage: RemoveBgUsage; history: CutoutHistoryEntry[] }>(
      fetch("/api/cutout/auto", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url }),
      })
    ),

  /** Manual (lasso) cut-out: the server re-cuts the drawn outlines from the full-size photo. Regions/width/height are in the editor's working-copy pixel space. */
  manualCutout: (sourceUrl: string, regions: CutoutRegion[], width: number, height: number) =>
    json<{ url: string }>(
      fetch("/api/cutout/manual", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sourceUrl, regions, width, height }),
      })
    ),

  getCutoutHistory: (sourceUrl: string) => json<{ entries: CutoutHistoryEntry[] }>(fetch(`/api/cutout/history?url=${encodeURIComponent(sourceUrl)}`)),

  addCutoutHistory: (sourceUrl: string, entry: { url: string; kind: "auto" | "manual"; regions?: CutoutRegion[] }) =>
    json<{ entries: CutoutHistoryEntry[] }>(
      fetch("/api/cutout/history", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sourceUrl, ...entry }),
      })
    ),
};

export interface RemoveBgUsage {
  used: number;
  limit: number;
  resetsAt: string;
}

export interface CutoutHistoryEntry {
  id: string;
  url: string;
  kind: "auto" | "manual";
  regions?: CutoutRegion[];
  createdAt: string;
}
