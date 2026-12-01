import { Icon } from "./Icon";
import { SettingRow } from "./SettingRow";
import type { CutoutElement, ImageState } from "../types/calendar";
import "./CustomElementEditor.css";

interface Props {
  cutout: CutoutElement;
  /** The card's own base image — position/scale sliders here write directly into it, since a cutout has no transform of its own (see types/calendar.ts). */
  image: ImageState | undefined;
  onChange: (patch: Partial<CutoutElement>) => void;
  onImageChange: (patch: Partial<ImageState>) => void;
  onRemove: () => void;
}

/** The editor controls for one subject-cutout special element. Deliberately minimal — position, scale, and rotation aren't separate settings here, they're the card's own image transform (adjusting either one moves both, since they're the same underlying field). */
export function CutoutEditor({ cutout, image, onChange, onImageChange, onRemove }: Props) {
  return (
    <div className="ce-editor">
      <div className="ce-occlude-row">
        <label className="ce-occlude-check">
          <input type="checkbox" checked={cutout.occludeDate} onChange={(e) => onChange({ occludeDate: e.target.checked })} />
          Occlude date
        </label>
        <label className="ce-occlude-check">
          <input type="checkbox" checked={cutout.occludeTitle} onChange={(e) => onChange({ occludeTitle: e.target.checked })} />
          Occlude title
        </label>
      </div>
      <SettingRow label="Opacity" icon="opacity" value={cutout.opacity} defaultValue={1} min={0} max={1} step={0.05} onChange={(v) => onChange({ opacity: v })} />
      <SettingRow label="Feather edge" icon="feather" value={cutout.feather ?? 0} defaultValue={0} min={0} max={20} step={0.5} unit="px" onChange={(v) => onChange({ feather: v })} />
      <SettingRow
        label="Position X"
        icon="horizontal_distance"
        value={image?.offsetX ?? 0}
        defaultValue={0}
        min={-300}
        max={300}
        step={0.5}
        unit="px"
        disabled={!image}
        onChange={(v) => onImageChange({ offsetX: v })}
      />
      <SettingRow
        label="Position Y"
        icon="vertical_distance"
        value={image?.offsetY ?? 0}
        defaultValue={0}
        min={-300}
        max={300}
        step={0.5}
        unit="px"
        disabled={!image}
        onChange={(v) => onImageChange({ offsetY: v })}
      />
      <SettingRow label="Scale" icon="scale" value={image?.scale ?? 1} defaultValue={1} min={0.1} max={8} step={0.001} disabled={!image} onChange={(v) => onImageChange({ scale: v })} />

      <button type="button" className="ce-remove" onClick={onRemove}>
        <Icon name="delete" size={13} /> Remove this element
      </button>
    </div>
  );
}
