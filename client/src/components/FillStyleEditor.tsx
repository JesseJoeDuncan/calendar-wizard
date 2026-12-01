import { useRef } from "react";
import { ColorRow } from "./PropertyRows";
import { Icon } from "./Icon";
import { SettingRow } from "./SettingRow";
import { api } from "../lib/api";
import type { FillStyle } from "../types/calendar";
import "./FillStyleEditor.css";

const DEFAULT_FILL_COLOR = "#2f6f7a";

const TYPE_OPTIONS: { value: FillStyle["type"]; label: string }[] = [
  { value: "color", label: "Solid" },
  { value: "gradient", label: "Gradient" },
  { value: "image", label: "Photo" },
];

interface Props {
  fill: FillStyle;
  onChange: (patch: Partial<FillStyle>) => void;
}

/** A color/gradient/photo fill editor — Photoshop-style two-stop gradient with an angle dial, and a photo upload with the same scale/position/rotate/flip controls a movie card's own image gets. */
export function FillStyleEditor({ fill, onChange }: Props) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  async function handleUpload(file: File) {
    const localUrl = URL.createObjectURL(file);
    try {
      const { url } = await api.uploadImage(file);
      onChange({ type: "image", value: url });
    } catch (err) {
      console.error(err);
      onChange({ type: "image", value: localUrl });
    }
  }

  return (
    <div className="fse">
      <div className="fse-type-row">
        {TYPE_OPTIONS.map((opt) => (
          <button
            key={opt.value}
            type="button"
            className={`fse-type-btn ${fill.type === opt.value ? "sel" : ""}`}
            onClick={() => {
              if (opt.value === fill.type) return;
              // A color/gradient hex and an image URL aren't interchangeable — carrying one over
              // as the other (e.g. treating "#2f6f7a" as an image src) sends a bogus proxy request.
              const value = opt.value === "image" ? (fill.type === "image" ? fill.value : "") : fill.type === "image" ? DEFAULT_FILL_COLOR : fill.value || DEFAULT_FILL_COLOR;
              onChange({ type: opt.value, value });
            }}
          >
            {opt.label}
          </button>
        ))}
      </div>

      {fill.type === "color" && <ColorRow label="Color" value={fill.value} defaultValue={DEFAULT_FILL_COLOR} onChange={(hex) => onChange({ value: hex })} />}

      {fill.type === "gradient" && (
        <>
          <div className="fse-gradient-stops">
            <ColorRow label="Start color" value={fill.value} defaultValue={DEFAULT_FILL_COLOR} onChange={(hex) => onChange({ value: hex })} />
            <ColorRow label="End color" value={fill.value2 || fill.value} defaultValue={DEFAULT_FILL_COLOR} onChange={(hex) => onChange({ value2: hex })} />
          </div>
          <div
            className="fse-gradient-preview"
            style={{ background: `linear-gradient(${(fill.gradientAngle ?? 45) + 90}deg, ${fill.value}, ${fill.value2 || fill.value})` }}
          />
          <SettingRow label="Angle" icon="rotate_element" value={fill.gradientAngle ?? 45} defaultValue={45} min={0} max={360} step={1} unit="°" onChange={(v) => onChange({ gradientAngle: v })} />
        </>
      )}

      {fill.type === "image" && (
        <div className="fse-image-block">
          <div className="fse-image-row">
            {fill.value && <img className="fse-thumb" src={fill.value} alt="" />}
            <button type="button" className="link-btn" onClick={() => fileInputRef.current?.click()}>
              <Icon name="upload_image" size={14} /> {fill.value ? "Replace photo" : "Upload photo"}
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              style={{ display: "none" }}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleUpload(file);
                e.target.value = "";
              }}
            />
          </div>
          <div className="fse-transform-row">
            <button
              type="button"
              className={`del-btn ${fill.imageFlipHorizontal ? "sel" : ""}`}
              onClick={() => onChange({ imageFlipHorizontal: !fill.imageFlipHorizontal })}
              disabled={!fill.value}
              title="Flip horizontal"
            >
              <Icon name="flip_horizontal" size={15} />
            </button>
            <button
              type="button"
              className={`del-btn ${fill.imageFlipVertical ? "sel" : ""}`}
              onClick={() => onChange({ imageFlipVertical: !fill.imageFlipVertical })}
              disabled={!fill.value}
              title="Flip vertical"
            >
              <Icon name="flip_vertical" size={15} />
            </button>
          </div>
          <SettingRow label="Scale" icon="scale" value={fill.imageScale ?? 1} defaultValue={1} min={0.1} max={8} step={0.001} disabled={!fill.value} onChange={(v) => onChange({ imageScale: v })} />
          <SettingRow
            label="Position X"
            icon="horizontal_distance"
            value={fill.imageOffsetX ?? 0}
            defaultValue={0}
            min={-300}
            max={300}
            step={0.5}
            unit="px"
            disabled={!fill.value}
            onChange={(v) => onChange({ imageOffsetX: v })}
          />
          <SettingRow
            label="Position Y"
            icon="vertical_distance"
            value={fill.imageOffsetY ?? 0}
            defaultValue={0}
            min={-300}
            max={300}
            step={0.5}
            unit="px"
            disabled={!fill.value}
            onChange={(v) => onChange({ imageOffsetY: v })}
          />
          <SettingRow
            label="Rotation"
            icon="rotate_element"
            value={fill.imageRotation ?? 0}
            defaultValue={0}
            min={-180}
            max={180}
            step={1}
            unit="°"
            disabled={!fill.value}
            onChange={(v) => onChange({ imageRotation: v })}
          />
        </div>
      )}
    </div>
  );
}
