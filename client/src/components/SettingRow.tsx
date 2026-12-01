import type { ReactNode } from "react";
import { Icon, type IconName } from "./Icon";
import "./SettingRow.css";

interface Props {
  label: string;
  value: number;
  defaultValue: number;
  min: number;
  max: number;
  step?: number;
  onChange: (v: number) => void;
  disabled?: boolean;
  unit?: string;
  /** When set, the row shows this icon instead of the text label (label becomes its hover tooltip) — for settings common enough throughout the app to recognize by symbol alone. */
  icon?: IconName;
  /** Small control shown right beside the label (e.g. a link-across-lines toggle). */
  labelExtra?: ReactNode;
}

/** Characters needed to show the largest value this row's range can hold, at the precision its step implies. */
function valueChars(min: number, max: number, step: number): number {
  const decimals = Math.min(4, (String(step).split(".")[1] ?? "").length);
  return Math.max(min.toFixed(decimals).length, max.toFixed(decimals).length);
}

/** A slider paired with a visible numeric value and a reset-to-default button. */
export function SettingRow({ label, value, defaultValue, min, max, step = 1, onChange, disabled, unit, icon, labelExtra }: Props) {
  return (
    <div className="setting-row">
      <div className="setting-row-head">
        <div className="setting-row-left">
        {icon ? (
          <span className="setting-row-label setting-row-label-icon" title={label}>
            <Icon name={icon} title={label} /> <span className="setting-row-label-subtle">{label}</span>
          </span>
        ) : (
          <span className="setting-row-label">{label}</span>
        )}
        {labelExtra}
        </div>
        <div className="setting-row-value">
          <input
            type="number"
            className="setting-num"
            style={{ width: `calc(${valueChars(min, max, step)}ch + 2rem)` }}
            value={Number.isFinite(value) ? value : 0}
            min={min}
            max={max}
            step={step}
            disabled={disabled}
            onChange={(e) => onChange(Number(e.target.value))}
          />
          {unit && <span className="setting-unit">{unit}</span>}
          <button type="button" className="setting-reset" title="Reset to default" disabled={disabled} onClick={() => onChange(defaultValue)}>
            <Icon name="reset_to_default" size={13} />
          </button>
        </div>
      </div>
      <input type="range" min={min} max={max} step={step} value={Number.isFinite(value) ? value : 0} disabled={disabled} onChange={(e) => onChange(Number(e.target.value))} />
    </div>
  );
}
