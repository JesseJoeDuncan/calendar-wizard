import { HexColorInput } from "./HexColorInput";
import { Icon } from "./Icon";
import { SettingRow } from "./SettingRow";
import { computeAutoRibbonTextFillPct, computeRibbonTextGeometry, DEFAULT_RIBBON_STRIP_WIDTH_RATIO, RIBBON_ASSETS } from "../lib/ribbonGeometry";
import type { RibbonElement, RibbonSize } from "../types/calendar";
import "./CustomElementEditor.css";

const FONT_OPTIONS = ["Futura Wizard", "Futura Wizard Condensed", "Market Deco"];
const SIZES: { id: RibbonSize; label: string }[] = [
  { id: "short", label: "Short" },
  { id: "long", label: "Long" },
];
const FALLBACK_BOX_W = 240;

interface Props {
  ribbon: RibbonElement;
  boxWidth: number | null;
  onChange: (patch: Partial<RibbonElement>) => void;
  onRemove: () => void;
}

/** The editor controls for one corner-ribbon special element — its placement is fully automatic (see lib/ribbonGeometry.ts) beyond a small manual nudge, so there's no free-range position control here. */
export function RibbonEditor({ ribbon, boxWidth, onChange, onRemove }: Props) {
  const defaultScale = ((boxWidth ?? FALLBACK_BOX_W) * DEFAULT_RIBBON_STRIP_WIDTH_RATIO) / RIBBON_ASSETS[ribbon.size].stripWidth;

  // Text content, font, and ribbon size all change how much room the text has to fill without
  // spilling past the folded ends — whenever any of them changes, re-suggest a "Text size" % that
  // just fits (visibly moving that slider), without touching it when the user drags it themselves.
  function applyWithAutoFit(patch: Partial<RibbonElement>) {
    const next = { ...ribbon, ...patch };
    if (next.text) {
      const geom = computeRibbonTextGeometry(next.size, next.scale);
      onChange({ ...patch, textFillPct: computeAutoRibbonTextFillPct(next.text, geom, next.textFontFamily) });
    } else {
      onChange(patch);
    }
  }

  return (
    <div className="ce-editor">
      <div className="just-row">
        {SIZES.map((s) => (
          <button key={s.id} type="button" className={`just-btn ribbon-size-btn ${ribbon.size === s.id ? "sel" : ""}`} onClick={() => applyWithAutoFit({ size: s.id })}>
            {s.label}
          </button>
        ))}
      </div>

      <div className="field-group">
        <label>Ribbon color</label>
        <HexColorInput value={ribbon.color} onChange={(hex) => onChange({ color: hex })} />
      </div>
      <SettingRow label="Scale" icon="scale" value={ribbon.scale} defaultValue={defaultScale} min={0.01} max={0.1} step={0.001} onChange={(v) => onChange({ scale: v })} />
      <SettingRow label="Position X" icon="horizontal_distance" value={ribbon.offsetX} defaultValue={0} min={-8} max={8} step={0.25} unit="px" onChange={(v) => onChange({ offsetX: v })} />
      <SettingRow label="Position Y" icon="vertical_distance" value={ribbon.offsetY} defaultValue={0} min={-8} max={8} step={0.25} unit="px" onChange={(v) => onChange({ offsetY: v })} />

      <div className="field-group">
        <label>Ribbon text</label>
        <input className="field-input" type="text" placeholder="e.g. 4K Restoration" value={ribbon.text} onChange={(e) => applyWithAutoFit({ text: e.target.value })} />
      </div>
      <div className="field-group">
        <label>Text color</label>
        <HexColorInput value={ribbon.textColor} onChange={(hex) => onChange({ textColor: hex })} />
      </div>
      <label className="drawer-field ce-font-field">
        <span title="Font">
          <Icon name="font" size={13} />
        </span>
        <select value={ribbon.textFontFamily} onChange={(e) => applyWithAutoFit({ textFontFamily: e.target.value })}>
          {FONT_OPTIONS.map((f) => (
            <option key={f} value={f}>
              {f}
            </option>
          ))}
        </select>
      </label>
      <SettingRow label="Kerning" icon="kerning" value={ribbon.textKerning} defaultValue={0} min={-4} max={12} step={0.1} onChange={(v) => onChange({ textKerning: v })} />
      <SettingRow
        label="Text size"
        icon="text_size"
        value={ribbon.textFillPct}
        defaultValue={ribbon.text ? computeAutoRibbonTextFillPct(ribbon.text, computeRibbonTextGeometry(ribbon.size, ribbon.scale), ribbon.textFontFamily) : 85}
        min={10}
        max={100}
        step={1}
        unit="%"
        onChange={(v) => onChange({ textFillPct: v })}
      />
      <SettingRow label="Text position" icon="vertical_distance" value={ribbon.textOffset} defaultValue={0} min={-20} max={20} step={0.5} unit="px" onChange={(v) => onChange({ textOffset: v })} />

      <button type="button" className="ce-remove" onClick={onRemove}>
        <Icon name="delete" size={13} /> Remove this element
      </button>
    </div>
  );
}
