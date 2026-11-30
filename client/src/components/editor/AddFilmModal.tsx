import { useState } from "react";
import { api } from "../../lib/api";
import type { DraftTitle } from "../../lib/draftTypes";
import { makeCalendarTitle } from "../../lib/titleDefaults";
import type { Calendar, Title } from "../../types/calendar";
import { Icon } from "../Icon";
import { TitleRow } from "../TitleRow";
import "./AddFilmModal.css";

interface Props {
  calendar: Calendar;
  onClose: () => void;
  onAdd: (title: Title) => void;
}

/** Suggests a date a week after the calendar's latest screening — the usual cadence for a weekly series. */
function suggestDate(calendar: Calendar): string {
  const latest = calendar.titles.map((t) => t.date).filter(Boolean).sort().pop();
  if (!latest) return "";
  const d = new Date(`${latest}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return "";
  d.setUTCDate(d.getUTCDate() + 7);
  return d.toISOString().slice(0, 10);
}

/**
 * "Add film" from inside the editor: search TMDB (same title search as the start page), pick a date,
 * optionally a series. A TMDB match also brings its runtime, rating, and image candidates, with the
 * first backdrop chosen as the card image — exactly what the start-page flow does — and everything
 * can still be changed afterward in the film's Details panel.
 */
export function AddFilmModal({ calendar, onClose, onAdd }: Props) {
  const [draft, setDraft] = useState<DraftTitle>(() => ({ id: crypto.randomUUID(), date: suggestDate(calendar), name: "" }));
  const [seriesId, setSeriesId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [skipDetails, setSkipDetails] = useState(false);

  const canAdd = draft.name.trim().length > 0 && Boolean(draft.date) && !busy;

  async function handleAdd() {
    if (!canAdd) return;
    setBusy(true);
    setError(null);
    let title = makeCalendarTitle({ id: draft.id, name: draft.name.trim(), date: draft.date, tmdbId: draft.tmdbId, seriesId: seriesId || undefined });

    if (draft.tmdbId && !skipDetails) {
      try {
        const detail = await api.getMovieDetail(draft.tmdbId);
        const candidates = [...detail.backdrops, ...detail.posters];
        const first = detail.backdrops[0] ?? detail.posters[0];
        title = {
          ...title,
          runtimeMinutes: detail.runtimeMinutes ?? undefined,
          mpaRating: detail.mpaRating,
          ratingVisible: calendar.theme.cardText.rating.visibleByRating[detail.mpaRating],
          imageCandidates: candidates.length > 0 ? candidates : undefined,
          image: first ? { source: "tmdb", tmdbPath: first.tmdbPath, url: first.fullUrl, scale: 1, offsetX: 0, offsetY: 0, rotation: 0, flipHorizontal: false, flipVertical: false } : undefined,
        };
      } catch (err) {
        console.error(err);
        setSkipDetails(true);
        setError("Couldn't load this film's details from TMDB. Press Add again to add it without them (you can pick an image in its Details panel).");
        setBusy(false);
        return;
      }
    }
    onAdd(title);
  }

  return (
    <div className="af-overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="af-panel" role="dialog" aria-label="Add a film">
        <div className="af-top">
          <h3>
            <Icon name="add_movie_card" size={16} /> Add a film
          </h3>
          <button type="button" className="icon-btn" onClick={onClose} title="Close">
            <Icon name="close_window" size={14} />
          </button>
        </div>

        <p className="af-hint">Search for the film, set its screening date, and it slots into the calendar by date. Everything you've already edited stays as it is.</p>

        <TitleRow
          title={draft}
          index={0}
          onChange={(next) => {
            setDraft(next);
            setSkipDetails(false);
            setError(null);
          }}
          onDelete={() => setDraft((d) => ({ ...d, name: "", tmdbId: undefined, posterUrl: undefined }))}
        />

        {calendar.series.length > 0 && (
          <label className="af-field">
            <span>Series tag</span>
            <select value={seriesId} onChange={(e) => setSeriesId(e.target.value)}>
              <option value="">No series</option>
              {calendar.series.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name || "Untitled series"}
                </option>
              ))}
            </select>
          </label>
        )}

        {error && <div className="af-error">{error}</div>}

        <div className="af-footer">
          <button type="button" className="btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="btn-dl" disabled={!canAdd} onClick={handleAdd}>
            {busy ? "Adding…" : "Add to calendar"}
          </button>
        </div>
      </div>
    </div>
  );
}
