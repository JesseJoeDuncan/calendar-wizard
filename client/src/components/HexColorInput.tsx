import { useEffect, useState } from "react";
import { ColorDroplet } from "./ColorDroplet";
import { Icon } from "./Icon";
import "./HexColorInput.css";

interface Props {
  value: string;
  onChange: (hex: string) => void;
  /** When given, shows a reset-to-default button. */
  defaultValue?: string;
}

function normalizeHex(raw: string): string | null {
  const cleaned = raw.trim();
  const withHash = cleaned.startsWith("#") ? cleaned : `#${cleaned}`;
  if (/^#[0-9a-fA-F]{6}$/.test(withHash)) return withHash.toLowerCase();
  if (/^#[0-9a-fA-F]{3}$/.test(withHash)) {
    const [, r, g, b] = withHash;
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  return null;
}

/** The editable "#rrggbb" box. Commits on blur/Enter; anything that isn't a valid color snaps back. */
export function HexTextField({ value, onChange }: { value: string; onChange: (hex: string) => void }) {
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);

  function commit(raw: string) {
    const normalized = normalizeHex(raw);
    if (normalized) {
      onChange(normalized);
      setText(normalized);
    } else {
      setText(value);
    }
  }

  return (
    <input
      type="text"
      className="hex-color-text"
      value={text}
      spellCheck={false}
      onChange={(e) => setText(e.target.value)}
      onBlur={(e) => commit(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          commit(text);
          (e.target as HTMLInputElement).blur();
        }
      }}
    />
  );
}

/** Color droplet (tinted with the color; click to pick) plus an editable hex field — for colors that aren't a labelled property row (palette entries, gradient stops). */
export function HexColorInput({ value, onChange, defaultValue }: Props) {
  return (
    <div className="hex-color-input">
      <ColorDroplet value={value} onChange={onChange} />
      <HexTextField value={value} onChange={onChange} />
      {defaultValue !== undefined && (
        <button type="button" className="setting-reset" title="Reset to default" onClick={() => onChange(defaultValue)}>
          <Icon name="reset_to_default" size={13} />
        </button>
      )}
    </div>
  );
}
