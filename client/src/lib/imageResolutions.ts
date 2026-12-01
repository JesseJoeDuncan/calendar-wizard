import { useEffect, useState } from "react";
import { api } from "./api";
import type { ImageCandidate } from "../types/calendar";

export interface Resolution {
  width: number;
  height: number;
}

/** Sizes learned from the server this session, by image path (paths are unique across movies). */
const learned = new Map<string, Resolution>();
/** Lookups already under way, so reopening a card doesn't ask twice. */
const asked = new Set<string>();

/**
 * The pixel size of each of a title's image candidates, keyed by tmdbPath. Candidates saved with
 * their size use it directly; for ones saved before sizes were recorded, the server is asked —
 * for exactly those images, so it doesn't matter how TMDB's ranking has drifted since the card was made.
 */
export function useCandidateResolutions(tmdbId: number | undefined, candidates: ImageCandidate[]): Map<string, Resolution> {
  const [, bump] = useState(0);
  const unknownPaths = candidates.filter((c) => !(c.width && c.height) && !learned.has(c.tmdbPath)).map((c) => c.tmdbPath);
  const key = unknownPaths.join(",");

  useEffect(() => {
    if (!tmdbId || unknownPaths.length === 0) return;
    const todo = unknownPaths.filter((p) => !asked.has(p));
    if (todo.length === 0) return;
    todo.forEach((p) => asked.add(p));
    api
      .getImageSizes(tmdbId, todo)
      .then(({ sizes }) => {
        for (const [path, [width, height]] of Object.entries(sizes)) learned.set(path, { width, height });
        bump((n) => n + 1);
      })
      .catch(() => todo.forEach((p) => asked.delete(p))); // try again next time
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tmdbId, key]);

  const out = new Map<string, Resolution>();
  for (const c of candidates) {
    const known = c.width && c.height ? { width: c.width, height: c.height } : learned.get(c.tmdbPath);
    if (known) out.set(c.tmdbPath, known);
  }
  return out;
}

export type ResolutionScore = 1 | 2 | 3 | 4 | 5;

/**
 * Rates each image 1–5 by how its pixel count compares with the rest of its set: near the set's
 * average is a 3, well above it a 5, well below it a 1. "Well" is measured in standard deviations,
 * so a set of near-identical images stays all 3s instead of exaggerating tiny differences.
 * Backdrops and posters are rated against their own kind. Images without a known size get no score.
 */
export function scoreResolutions(candidates: ImageCandidate[], resolutions: Map<string, Resolution>): Map<string, ResolutionScore> {
  const scores = new Map<string, ResolutionScore>();
  for (const kind of ["backdrop", "poster"] as const) {
    const sized = candidates
      .filter((c) => c.kind === kind && resolutions.has(c.tmdbPath))
      .map((c) => {
        const r = resolutions.get(c.tmdbPath)!;
        return { path: c.tmdbPath, pixels: r.width * r.height };
      });
    if (sized.length === 0) continue;
    const mean = sized.reduce((a, s) => a + s.pixels, 0) / sized.length;
    const sd = Math.sqrt(sized.reduce((a, s) => a + (s.pixels - mean) ** 2, 0) / sized.length);
    for (const s of sized) {
      const z = sd > mean * 0.02 ? (s.pixels - mean) / sd : 0; // <2% spread: effectively all the same
      scores.set(s.path, z < -1 ? 1 : z < -0.35 ? 2 : z <= 0.35 ? 3 : z <= 1 ? 4 : 5);
    }
  }
  return scores;
}

/**
 * The candidates ordered by their 1–5 rating: every 5 first, then every 4, and so on. Within a
 * rating, higher pixel count comes first. Images with no rating yet (size still loading) follow, in
 * their original order.
 */
export function sortByResolution(candidates: ImageCandidate[], resolutions: Map<string, Resolution>, scores: Map<string, ResolutionScore>): ImageCandidate[] {
  const pixels = (c: ImageCandidate) => {
    const r = resolutions.get(c.tmdbPath);
    return r ? r.width * r.height : -1;
  };
  return candidates
    .map((c, i) => ({ c, i, score: scores.get(c.tmdbPath) ?? 0, px: pixels(c) }))
    .sort((a, b) => b.score - a.score || b.px - a.px || a.i - b.i)
    .map((x) => x.c);
}
