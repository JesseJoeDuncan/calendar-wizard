import { useEffect, useState } from "react";
import type { Series, Title } from "../../types/calendar";
import { Icon } from "../Icon";
import "./TitleCard.css";

interface Props {
  title: Title;
  series: Series[];
  selected?: boolean;
  onChange: (next: Title) => void;
  onSeriesChange: (seriesId: string | undefined) => void;
  onOpenDetails: () => void;
  /** Removes this film from the calendar (the layout re-flows around it). Two taps: the first arms, the second confirms. */
  onRemove?: () => void;
}

export function TitleCard({ title, series, selected, onChange, onSeriesChange, onOpenDetails, onRemove }: Props) {
  const swatchUrl = title.image?.cutoutUrl || title.image?.url;
  const [armed, setArmed] = useState(false);

  // An armed Remove button quietly disarms itself so a stray later click can't delete a film.
  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), 3500);
    return () => clearTimeout(t);
  }, [armed]);

  return (
    <div className={`title-card ${selected ? "title-card-selected" : ""}`}>
      <div className="tc-head">
        <input className="tc-name" value={title.name} onChange={(e) => onChange({ ...title, name: e.target.value })} placeholder="Title" />
        {onRemove && (
          <button
            type="button"
            className={`tc-remove ${armed ? "armed" : ""}`}
            title={armed ? "Click again to remove this film" : "Remove this film from the calendar"}
            aria-label={armed ? `Confirm removing ${title.name || "this film"}` : `Remove ${title.name || "this film"}`}
            onClick={() => {
              if (armed) {
                setArmed(false);
                onRemove();
              } else {
                setArmed(true);
              }
            }}
          >
            {armed ? "Remove?" : <Icon name="delete" size={13} />}
          </button>
        )}
      </div>
      <div className="tc-row">
        {swatchUrl ? <img className="tc-swatch" src={swatchUrl} alt="" /> : <div className="tc-swatch tc-swatch-empty" />}
        <input
          className="tc-mini-field tc-runtime"
          type="number"
          min={0}
          value={title.runtimeMinutes ?? ""}
          onChange={(e) => onChange({ ...title, runtimeMinutes: Number(e.target.value) || undefined })}
          placeholder="min"
        />
        <span className="tc-unit">min</span>
      </div>
      <div className="tc-row">
        <select className="tc-mini-field" value={title.seriesId ?? ""} onChange={(e) => onSeriesChange(e.target.value || undefined)}>
          <option value="">No series</option>
          {series.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name || "Untitled series"}
            </option>
          ))}
        </select>
      </div>
      <button className="tc-details-btn" onClick={onOpenDetails} title="Details">
        <Icon name="edit" size={14} /> Details
      </button>
    </div>
  );
}
