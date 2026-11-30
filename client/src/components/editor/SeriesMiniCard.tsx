import { useState } from "react";
import type { Calendar, FillStyle, Series } from "../../types/calendar";
import { FillStyleEditor } from "../FillStyleEditor";
import { Icon } from "../Icon";
import "./SeriesMiniCard.css";
import { FontSelect } from "../FontSelect";
import { SERIES_TEXT_EFFECT_FALLBACKS as FX } from "../../lib/seriesTextEffects";


interface Props {
  series: Series;
  calendar: Calendar;
  onChange: (next: Series) => void;
}

export function SeriesMiniCard({ series, calendar, onChange }: Props) {
  const [styleOpen, setStyleOpen] = useState(false);
  const memberNames = calendar.titles.filter((t) => t.seriesId === series.id).map((t) => t.name);
  const words = series.name.split(/\s+/).filter(Boolean);

  function updateStyle(patch: Partial<Series["bandStyle"]>) {
    onChange({ ...series, bandStyle: { ...series.bandStyle, ...patch } });
  }

  function updateBackground(patch: Partial<FillStyle>) {
    updateStyle({ background: { ...series.bandStyle.background, ...patch } });
  }

  function updateWordSize(index: number, size: number) {
    const next = words.map((_, i) => series.bandStyle.wordSizes?.[i] ?? series.bandStyle.fontSize);
    next[index] = size;
    updateStyle({ wordSizes: next });
  }

  return (
    <div className="series-mini">
      <div className="sm-row">
        <Icon name="tag" size={14} />
        <input className="sm-title" value={series.name} onChange={(e) => onChange({ ...series, name: e.target.value })} />
        <button className="sm-style-btn" onClick={() => setStyleOpen((v) => !v)} title="Tag style">
          <Icon name="edit" />
        </button>
      </div>
      <div className="sm-sub">{memberNames.length ? memberNames.join(" · ") : "No titles assigned yet"}</div>

      {styleOpen && (
        <div className="sm-style-panel">
          <div className="sm-field sm-field-col">
            <span>Background</span>
            <FillStyleEditor fill={series.bandStyle.background} onChange={updateBackground} />
          </div>
          <label className="sm-field">
            <span>Text color</span>
            <input type="color" value={series.bandStyle.textColor} onChange={(e) => updateStyle({ textColor: e.target.value })} />
          </label>
          <label className="sm-field">
            <span className="setting-row-label-icon" title="Font"><Icon name="font" size={13} /> <span className="setting-row-label-subtle">Font</span></span>
            <FontSelect value={series.bandStyle.fontFamily} onChange={(v) => updateStyle({ fontFamily: v })} />
          </label>
          <label className="sm-field">
            <span>All caps</span>
            <input type="checkbox" checked={series.bandStyle.uppercase !== false} onChange={(e) => updateStyle({ uppercase: e.target.checked })} />
          </label>
          <label className="sm-field">
            <span className="setting-row-label-icon" title="Base size"><Icon name="text_size" size={13} /> <span className="setting-row-label-subtle">Base size</span></span>
            <div className="sm-num-row">
              <input type="range" min={6} max={40} step={0.1} value={series.bandStyle.fontSize} onChange={(e) => updateStyle({ fontSize: Number(e.target.value) })} />
              <input type="number" className="sm-num" step={0.1} value={series.bandStyle.fontSize} onChange={(e) => updateStyle({ fontSize: Number(e.target.value) })} />
            </div>
          </label>
          <label className="sm-field">
            <span className="setting-row-label-icon" title="Text opacity"><Icon name="opacity" size={13} /> <span className="setting-row-label-subtle">Text opacity</span></span>
            <input type="range" min={0} max={1} step={0.02} value={series.bandStyle.opacity} onChange={(e) => updateStyle({ opacity: Number(e.target.value) })} />
          </label>
          <label className="sm-field">
            <span className="setting-row-label-icon" title="Shadow color"><Icon name="dropshadow" size={13} /> <span className="setting-row-label-subtle">Shadow color</span></span>
            <input type="color" value={series.bandStyle.dropShadowColor ?? "#000000"} onChange={(e) => updateStyle({ dropShadowColor: e.target.value })} />
          </label>
          <label className="sm-field">
            <span className="setting-row-label-icon" title="Shadow opacity"><Icon name="opacity" size={13} /> <span className="setting-row-label-subtle">Shadow opacity</span></span>
            <input type="range" min={0} max={1} step={0.05} value={series.bandStyle.dropShadowOpacity ?? 0} onChange={(e) => updateStyle({ dropShadowOpacity: Number(e.target.value) })} />
          </label>
          <label className="sm-field">
            <span className="setting-row-label-icon" title="Shadow blur"><Icon name="dropshadow" size={13} /> <span className="setting-row-label-subtle">Shadow blur</span></span>
            <input type="range" min={0} max={20} step={0.5} value={series.bandStyle.dropShadowBlur ?? FX.dropShadowBlur} onChange={(e) => updateStyle({ dropShadowBlur: Number(e.target.value) })} />
          </label>
          <label className="sm-field">
            <span className="setting-row-label-icon" title="Shadow X"><Icon name="horizontal_distance" size={13} /> <span className="setting-row-label-subtle">Shadow X</span></span>
            <input type="range" min={-10} max={10} step={0.5} value={series.bandStyle.dropShadowOffsetX ?? FX.dropShadowOffsetX} onChange={(e) => updateStyle({ dropShadowOffsetX: Number(e.target.value) })} />
          </label>
          <label className="sm-field">
            <span className="setting-row-label-icon" title="Shadow Y"><Icon name="vertical_distance" size={13} /> <span className="setting-row-label-subtle">Shadow Y</span></span>
            <input type="range" min={-10} max={10} step={0.5} value={series.bandStyle.dropShadowOffsetY ?? FX.dropShadowOffsetY} onChange={(e) => updateStyle({ dropShadowOffsetY: Number(e.target.value) })} />
          </label>
          <label className="sm-field">
            <span className="setting-row-label-icon" title="Outline color"><Icon name="color_palette" size={13} /> <span className="setting-row-label-subtle">Outline color</span></span>
            <input type="color" value={series.bandStyle.outlineColor ?? FX.outlineColor} onChange={(e) => updateStyle({ outlineColor: e.target.value })} />
          </label>
          <label className="sm-field">
            <span className="setting-row-label-icon" title="Outline width"><Icon name="text_size" size={13} /> <span className="setting-row-label-subtle">Outline width</span></span>
            <input type="range" min={0} max={6} step={0.25} value={series.bandStyle.outlineWidth ?? FX.outlineWidth} onChange={(e) => updateStyle({ outlineWidth: Number(e.target.value) })} />
          </label>
          <label className="sm-field">
            <span className="setting-row-label-icon" title="Glow color"><Icon name="special_effect" size={13} /> <span className="setting-row-label-subtle">Neon glow color</span></span>
            <input type="color" value={series.bandStyle.glowColor ?? FX.glowColor} onChange={(e) => updateStyle({ glowColor: e.target.value })} />
          </label>
          <label className="sm-field">
            <span className="setting-row-label-icon" title="Glow size"><Icon name="special_effect" size={13} /> <span className="setting-row-label-subtle">Neon glow size</span></span>
            <input type="range" min={0} max={20} step={0.5} value={series.bandStyle.glowSize ?? FX.glowSize} onChange={(e) => updateStyle({ glowSize: Number(e.target.value) })} />
          </label>
          <label className="sm-field">
            <span className="setting-row-label-icon" title="Glow opacity"><Icon name="opacity" size={13} /> <span className="setting-row-label-subtle">Neon glow opacity</span></span>
            <input type="range" min={0} max={1} step={0.05} value={series.bandStyle.glowOpacity ?? FX.glowOpacity} onChange={(e) => updateStyle({ glowOpacity: Number(e.target.value) })} />
          </label>
          <label className="sm-field">
            <span className="setting-row-label-icon" title="Kerning"><Icon name="kerning" size={13} /> <span className="setting-row-label-subtle">Kerning</span></span>
            <input type="range" min={-4} max={12} step={0.1} value={series.bandStyle.kerning} onChange={(e) => updateStyle({ kerning: Number(e.target.value) })} />
          </label>
          <div className="sm-field">
            <span>Justify</span>
            <div className="sm-just-row">
              {(["left", "center", "right"] as const).map((j) => (
                <button
                  key={j}
                  type="button"
                  className={`sm-just-btn ${series.bandStyle.justify === j ? "sel" : ""}`}
                  onClick={() => updateStyle({ justify: j })}
                >
                  <Icon name={j === "left" ? "left_justify" : j === "right" ? "right_justify" : "center_justify"} size={12} />
                </button>
              ))}
            </div>
          </div>
          <label className="sm-field">
            <span className="setting-row-label-icon" title="Position X"><Icon name="horizontal_distance" size={13} /> <span className="setting-row-label-subtle">Position X</span></span>
            <input type="range" min={-100} max={100} step={0.5} value={series.bandStyle.offsetX} onChange={(e) => updateStyle({ offsetX: Number(e.target.value) })} />
          </label>
          <label className="sm-field">
            <span className="setting-row-label-icon" title="Position Y"><Icon name="vertical_distance" size={13} /> <span className="setting-row-label-subtle">Position Y</span></span>
            <input type="range" min={-40} max={40} step={0.5} value={series.bandStyle.offsetY} onChange={(e) => updateStyle({ offsetY: Number(e.target.value) })} />
          </label>

          {words.length > 1 && (
            <div className="sm-word-sizes">
              <div className="sm-word-head">
                <span>Per-word size</span>
                <button type="button" className="sm-link-btn" onClick={() => updateStyle({ wordSizes: undefined })}>
                  Reset all
                </button>
              </div>
              {words.map((word, i) => (
                <label className="sm-field" key={i}>
                  <span className="sm-word-label" title={word}>
                    {word}
                  </span>
                  <input
                    type="range"
                    min={6}
                    max={60}
                    step={0.1}
                    value={series.bandStyle.wordSizes?.[i] ?? series.bandStyle.fontSize}
                    onChange={(e) => updateWordSize(i, Number(e.target.value))}
                  />
                </label>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
