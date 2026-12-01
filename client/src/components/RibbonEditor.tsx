import { useEffect, useRef, useState } from "react";
import { ColorRow, FontRow } from "./PropertyRows";
import { Icon } from "./Icon";
import { SettingRow } from "./SettingRow";
import { DEFAULT_RIBBON_STRIP_WIDTH_RATIO, RIBBON_ASSETS } from "../lib/ribbonGeometry";
import { autoRibbonLinePct, DEFAULT_RIBBON_COLOR, DEFAULT_RIBBON_FONT, DEFAULT_RIBBON_TEXT_COLOR, DEFAULT_RIBBON_LINE_SPACING, makeRibbonLine, migrateRibbon, RIBBON_MAX_LINES, ribbonLineHeightCapPct } from "../lib/ribbonLines";
import type { RibbonElement, RibbonLinkable, RibbonSize, RibbonTextLine } from "../types/calendar";
import "./CustomElementEditor.css";
import { LinkToggle } from "./LinkToggle";

const SIZES: { id: RibbonSize; label: string }[] = [
  { id: "short", label: "Short" },
  { id: "long", label: "Long" },
];
const FALLBACK_BOX_W = 240;
const PLACEHOLDERS = ["e.g. 4K Restoration", "Second line", "Third line"];

interface Props {
  ribbon: RibbonElement;
  boxWidth: number | null;
  onChange: (patch: Partial<RibbonElement>) => void;
  onRemove: () => void;
}

/**
 * The editor controls for one corner-ribbon special element — its placement is fully automatic (see
 * lib/ribbonGeometry.ts) beyond a small manual nudge, so there's no free-range position control here.
 *
 * The text can run to 3 lines. Each line has its own text and formatting; the highlighted line is the
 * one the formatting controls edit. Each formatting option (font, color, kerning, size) has its own
 * chain toggle: when closed, a change to that option reaches every line; when open, only the
 * highlighted one. Line spacing and text position belong to the ribbon as a whole.
 */
export function RibbonEditor({ ribbon: rawRibbon, boxWidth, onChange, onRemove }: Props) {
  const ribbon = migrateRibbon(rawRibbon);
  const defaultScale = ((boxWidth ?? FALLBACK_BOX_W) * DEFAULT_RIBBON_STRIP_WIDTH_RATIO) / RIBBON_ASSETS[ribbon.size].stripWidth;

  const [selected, setSelected] = useState(0);
  const inputRefs = useRef<(HTMLInputElement | null)[]>([]);
  const focusAfterRender = useRef<number | null>(null);

  const n = ribbon.lines.length;
  const multi = n > 1;
  const sel = Math.min(selected, n - 1);
  const line = ribbon.lines[sel];
  const linked = ribbon.linked;

  useEffect(() => {
    if (focusAfterRender.current !== null) {
      inputRefs.current[focusAfterRender.current]?.focus();
      focusAfterRender.current = null;
    }
  });

  /** Does a change to `prop` made on the highlighted line also land on line `k`? */
  const reaches = (prop: RibbonLinkable, k: number) => k === sel || (multi && linked[prop]);

  // Text, font, ribbon size and the number of lines all change how much room a line has — whenever one
  // does, re-suggest "Text size" so the line just fits (visibly moving the slider), without touching it
  // when the user drags the slider themselves. If size is matched across lines, they all take the
  // smallest suggestion, so every line still fits.
  function refit(lines: RibbonTextLine[], ids?: Set<number>, ribbonForFit: Pick<RibbonElement, "size" | "scale"> = ribbon): RibbonTextLine[] {
    const auto = lines.map((l) => autoRibbonLinePct(l, ribbonForFit, lines.length, ribbon.lineSpacing));
    if (lines.length > 1 && linked.fillPct) {
      const m = Math.min(...auto);
      return lines.map((l) => ({ ...l, fillPct: m }));
    }
    return lines.map((l, k) => (!ids || ids.has(k) ? { ...l, fillPct: auto[k] } : l));
  }

  function setText(i: number, text: string) {
    onChange({ lines: refit(ribbon.lines.map((l, k) => (k === i ? { ...l, text } : l)), new Set([i])) });
  }

  function applyFormat<K extends RibbonLinkable>(prop: K, value: RibbonTextLine[K]) {
    let lines = ribbon.lines.map((l, k) => (reaches(prop, k) ? { ...l, [prop]: value } : l));
    if (prop === "fontFamily") lines = refit(lines, new Set(lines.map((_, k) => k).filter((k) => reaches(prop, k))));
    onChange({ lines });
  }

  /** Closing a chain matches the other lines to the highlighted one right away; opening it just lets lines differ again. */
  function toggleLink(prop: RibbonLinkable) {
    const on = !linked[prop];
    let lines = ribbon.lines;
    if (on && multi) {
      const v = line[prop];
      lines = lines.map((l) => ({ ...l, [prop]: v }));
      if (prop === "fontFamily" && !linked.fillPct) lines = refit(lines); // a matched font changes every line's width
    }
    onChange({ linked: { ...linked, [prop]: on }, lines });
  }

  function changeRibbonSize(size: RibbonSize) {
    onChange({ size, lines: refit(ribbon.lines, undefined, { size, scale: ribbon.scale }) });
  }

  function addLine(after = n - 1) {
    if (n >= RIBBON_MAX_LINES) return;
    const base = ribbon.lines[Math.min(sel, n - 1)];
    const cap = ribbonLineHeightCapPct(n + 1, ribbon.lineSpacing);
    // Existing lines only shrink if they'd no longer fit the strip beside a new line; none are enlarged.
    const shrunk = ribbon.lines.map((l) => ({ ...l, fillPct: Math.min(l.fillPct, cap) }));
    const fresh = makeRibbonLine({ fontFamily: base.fontFamily, color: base.color, kerning: base.kerning, fillPct: linked.fillPct ? Math.min(base.fillPct, cap) : cap });
    let lines = [...shrunk.slice(0, after + 1), fresh, ...shrunk.slice(after + 1)];
    if (linked.fillPct) {
      const m = Math.min(...lines.map((l) => l.fillPct));
      lines = lines.map((l) => ({ ...l, fillPct: m }));
    }
    onChange({ lines });
    setSelected(after + 1);
    focusAfterRender.current = after + 1;
  }

  function removeLine(i: number) {
    if (n <= 1) return;
    onChange({ lines: ribbon.lines.filter((_, k) => k !== i) });
    const to = Math.max(0, i - 1);
    setSelected(to);
    focusAfterRender.current = to;
  }

  const chain = (prop: RibbonLinkable) => (multi ? <LinkToggle linked={linked[prop]} onToggle={() => toggleLink(prop)} /> : undefined);

  return (
    <div className="ce-editor">
      <div className="just-row">
        {SIZES.map((s) => (
          <button key={s.id} type="button" className={`just-btn ribbon-size-btn ${ribbon.size === s.id ? "sel" : ""}`} onClick={() => changeRibbonSize(s.id)}>
            {s.label}
          </button>
        ))}
      </div>

      <ColorRow label="Ribbon color" value={ribbon.color} defaultValue={DEFAULT_RIBBON_COLOR} onChange={(hex) => onChange({ color: hex })} />
      <SettingRow label="Scale" icon="scale" value={ribbon.scale} defaultValue={defaultScale} min={0.01} max={0.1} step={0.001} onChange={(v) => onChange({ scale: v })} />
      <SettingRow label="Position X" icon="horizontal_distance" value={ribbon.offsetX} defaultValue={0} min={-8} max={8} step={0.25} unit="px" onChange={(v) => onChange({ offsetX: v })} />
      <SettingRow label="Position Y" icon="vertical_distance" value={ribbon.offsetY} defaultValue={0} min={-8} max={8} step={0.25} unit="px" onChange={(v) => onChange({ offsetY: v })} />

      <div className="field-group">
        <label>Ribbon text</label>
        <div className="rb-lines">
          {ribbon.lines.map((l, i) => (
            <div key={i} className={`rb-line ${i === sel && n > 1 ? "sel" : ""}`}>
              <button type="button" className="rb-line-num" onClick={() => setSelected(i)} title={`Edit the formatting of line ${i + 1}`} tabIndex={-1}>
                {i + 1}
              </button>
              <input
                ref={(el) => {
                  inputRefs.current[i] = el;
                }}
                className="field-input"
                type="text"
                placeholder={PLACEHOLDERS[i] ?? "Next line"}
                value={l.text}
                onFocus={() => setSelected(i)}
                onChange={(e) => setText(i, e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addLine(i);
                  } else if (e.key === "Backspace" && l.text === "" && n > 1) {
                    e.preventDefault();
                    removeLine(i);
                  }
                }}
              />
              {n > 1 && (
                <button type="button" className="rb-line-del" onClick={() => removeLine(i)} title={`Remove line ${i + 1}`} tabIndex={-1}>
                  <Icon name="close_window" size={11} />
                </button>
              )}
            </div>
          ))}
        </div>
        <button type="button" className="rb-add" onClick={() => addLine()} disabled={n >= RIBBON_MAX_LINES} title={n >= RIBBON_MAX_LINES ? `A ribbon holds up to ${RIBBON_MAX_LINES} lines` : "Add another line (or press Enter in a line)"}>
          <Icon name="add_minor" size={12} /> Add line
        </button>
      </div>

      <div className="rb-fmt-head">{multi ? `Line ${sel + 1} formatting` : "Text formatting"}</div>
      {multi && <p className="rb-fmt-hint">A closed chain matches that option across all lines.</p>}
      <ColorRow label="Text color" value={line.color} defaultValue={DEFAULT_RIBBON_TEXT_COLOR} onChange={(hex) => applyFormat("color", hex)} labelExtra={chain("color")} />
      <FontRow value={line.fontFamily} defaultValue={DEFAULT_RIBBON_FONT} onChange={(v) => applyFormat("fontFamily", v)} labelExtra={chain("fontFamily")} />
      <SettingRow label="Kerning" icon="kerning" value={line.kerning} defaultValue={0} min={-4} max={12} step={0.1} onChange={(v) => applyFormat("kerning", v)} labelExtra={chain("kerning")} />
      <SettingRow
        label="Text size"
        icon="text_size"
        value={line.fillPct}
        defaultValue={autoRibbonLinePct(line, ribbon, n, ribbon.lineSpacing)}
        min={10}
        max={100}
        step={1}
        unit="%"
        onChange={(v) => applyFormat("fillPct", v)}
        labelExtra={chain("fillPct")}
      />

      {n > 1 && <SettingRow label="Line spacing" icon="line_spacing" value={ribbon.lineSpacing} defaultValue={DEFAULT_RIBBON_LINE_SPACING} min={0.6} max={2} step={0.02} onChange={(v) => onChange({ lineSpacing: v })} />}
      <SettingRow label="Text position" icon="vertical_distance" value={ribbon.textOffset} defaultValue={0} min={-20} max={20} step={0.5} unit="px" onChange={(v) => onChange({ textOffset: v })} />

      <button type="button" className="ce-remove" onClick={onRemove}>
        <Icon name="delete" size={13} /> Remove this element
      </button>
    </div>
  );
}
