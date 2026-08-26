import { Icon } from "./Icon";
import { SettingRow } from "./SettingRow";
import { makeAnniversaryBadgeElement } from "../lib/specialElementDefaults";
import type { AnniversaryBadgeElement, AnniversaryYears } from "../types/calendar";
import "./CustomElementEditor.css";

const YEARS: AnniversaryYears[] = [5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 75, 80, 85, 90, 95, 100];

interface Props {
  badge: AnniversaryBadgeElement;
  boxWidth: number | null;
  boxHeight: number | null;
  dateMarginX: number;
  dateMarginY: number;
  onChange: (patch: Partial<AnniversaryBadgeElement>) => void;
  onRemove: () => void;
}

export function AnniversaryBadgeEditor({ badge, boxWidth, boxHeight, dateMarginX, dateMarginY, onChange, onRemove }: Props) {
  const def = makeAnniversaryBadgeElement(boxWidth, boxHeight, dateMarginX, dateMarginY);

  return (
    <div className="ce-editor">
      <div className="field-group">
        <label>Anniversary</label>
        <select className="field-input" value={badge.years} onChange={(e) => onChange({ years: Number(e.target.value) as AnniversaryYears })}>
          {YEARS.map((y) => (
            <option key={y} value={y}>
              {y}th Anniversary
            </option>
          ))}
        </select>
      </div>
      <SettingRow label="Position X" icon="horizontal_distance" value={badge.offsetX} defaultValue={def.offsetX} min={-150} max={150} step={0.5} unit="px" onChange={(v) => onChange({ offsetX: v })} />
      <SettingRow label="Position Y" icon="vertical_distance" value={badge.offsetY} defaultValue={def.offsetY} min={-150} max={150} step={0.5} unit="px" onChange={(v) => onChange({ offsetY: v })} />
      <SettingRow label="Rotation" icon="rotate_element" value={badge.rotation} defaultValue={0} min={-180} max={180} step={1} unit="°" onChange={(v) => onChange({ rotation: v })} />
      <SettingRow label="Scale" icon="scale" value={badge.scale} defaultValue={def.scale} min={0.02} max={2} step={0.01} onChange={(v) => onChange({ scale: v })} />
      <SettingRow label="Shadow opacity" icon="dropshadow" value={badge.dropShadowOpacity} defaultValue={0.4} min={0} max={1} step={0.05} onChange={(v) => onChange({ dropShadowOpacity: v })} />

      <button type="button" className="ce-remove" onClick={onRemove}>
        <Icon name="delete" size={13} /> Remove this element
      </button>
    </div>
  );
}
