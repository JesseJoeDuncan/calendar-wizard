import type { ReactNode } from "react";
import { ColorDroplet } from "./ColorDroplet";
import { HexTextField } from "./HexColorInput";
import { FontSelect } from "./FontSelect";
import { Icon } from "./Icon";
import "./SettingRow.css";

/** The reset-to-default button every property row ends with. */
function ResetButton({ onClick, disabled }: { onClick: () => void; disabled?: boolean }) {
  return (
    <button type="button" className="setting-reset" title="Reset to default" disabled={disabled} onClick={onClick}>
      <Icon name="reset_to_default" size={13} />
    </button>
  );
}

interface ColorRowProps {
  label: string;
  value: string;
  defaultValue: string;
  onChange: (hex: string) => void;
  /** Small control beside the label (e.g. a link-across-lines toggle). */
  labelExtra?: ReactNode;
  /** Extra content under the row (e.g. palette swatches). */
  children?: ReactNode;
}

/** A color property laid out like every other property row: [tinted color icon] label … [hex] [reset]. */
export function ColorRow({ label, value, defaultValue, onChange, labelExtra, children }: ColorRowProps) {
  return (
    <div className="setting-row color-row">
      <div className="setting-row-head">
        <div className="setting-row-left">
          <span className="setting-row-label setting-row-label-icon" title={label}>
            <ColorDroplet value={value} onChange={onChange} title={`${label} — click to pick`} />
            <span className="setting-row-label-subtle">{label}</span>
          </span>
          {labelExtra}
        </div>
        <div className="setting-row-value">
          <HexTextField value={value} onChange={onChange} />
          <ResetButton onClick={() => onChange(defaultValue)} />
        </div>
      </div>
      {children}
    </div>
  );
}

interface FontRowProps {
  value: string;
  defaultValue: string;
  onChange: (family: string) => void;
  label?: string;
  labelExtra?: ReactNode;
}

/** The font property: [font icon] Font … [reset], with the font picker spanning the row beneath (where other properties keep their slider). */
export function FontRow({ value, defaultValue, onChange, label = "Font", labelExtra }: FontRowProps) {
  return (
    <div className="setting-row font-row">
      <div className="setting-row-head">
        <div className="setting-row-left">
          <span className="setting-row-label setting-row-label-icon" title={label}>
            <Icon name="font" title={label} /> <span className="setting-row-label-subtle">{label}</span>
          </span>
          {labelExtra}
        </div>
        <div className="setting-row-value">
          <ResetButton onClick={() => onChange(defaultValue)} />
        </div>
      </div>
      <FontSelect value={value} onChange={onChange} />
    </div>
  );
}
