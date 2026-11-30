import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { BUILTIN_FONTS, ensureFontLoaded, ensurePreviewLoaded, getGoogleFont, isPreviewLoaded, previewFamilyName } from "../lib/fontLoader";
import { FONT_CATEGORIES, GOOGLE_FONTS, type GoogleFont } from "../lib/googleFonts";
import "./FontSelect.css";

interface Props {
  value: string;
  onChange: (family: string) => void;
}

interface Entry {
  family: string;
  google?: GoogleFont;
}

interface Group {
  label: string;
  entries: Entry[];
}

/** The popover is portaled to <body>, outside any locally-themed container (e.g. the always-dark Default Settings modal), so it copies the trigger's resolved theme tokens. */
const THEME_VARS = ["--surface", "--surface-2", "--surface-3", "--text", "--text-muted", "--border", "--border-strong", "--accent", "--accent-ink", "--accent-soft", "--focus", "--chip-bg", "--chip-ink", "--bevel-light", "--bevel-dark", "--shadow", "--radius-sm"];

const BASE_GROUPS: Group[] = [
  { label: "Calendar Wizard", entries: BUILTIN_FONTS.map((family) => ({ family })) },
  ...FONT_CATEGORIES.map(({ key, label }) => ({
    label,
    entries: GOOGLE_FONTS.filter((f) => f.category === key).map((google) => ({ family: google.family, google })),
  })),
];

/** CSS font-family for showing `entry`'s own name in its own typeface (falls back to the UI font until the preview loads). */
function previewStack(entry: Entry): string | undefined {
  if (!entry.google) return `"${entry.family}", sans-serif`;
  return isPreviewLoaded(entry.google) ? `"${previewFamilyName(entry.google)}", sans-serif` : undefined;
}

/** One row. Loads its tiny name-only preview font the first time it scrolls near the visible area. */
function FontOption({ entry, selected, active, onPick, onHover, scrollRoot }: { entry: Entry; selected: boolean; active: boolean; onPick: () => void; onHover: () => void; scrollRoot: HTMLElement | null }) {
  const ref = useRef<HTMLButtonElement>(null);
  const [, force] = useState(0);

  useEffect(() => {
    const google = entry.google;
    if (!google || isPreviewLoaded(google)) return;
    const el = ref.current;
    if (!el) return;
    let cancelled = false;
    const observer = new IntersectionObserver(
      (hits) => {
        if (!hits[0]?.isIntersecting) return;
        observer.disconnect();
        ensurePreviewLoaded(google).then(() => {
          if (!cancelled) force((n) => n + 1);
        });
      },
      { root: scrollRoot, rootMargin: "240px 0px" }
    );
    observer.observe(el);
    return () => {
      cancelled = true;
      observer.disconnect();
    };
  }, [entry.google, scrollRoot]);

  return (
    <button
      ref={ref}
      type="button"
      role="option"
      aria-selected={selected}
      className={`fs-option ${selected ? "selected" : ""} ${active ? "active" : ""}`}
      style={{ fontFamily: previewStack(entry) }}
      onClick={onPick}
      onMouseMove={onHover}
      data-family={entry.family}
    >
      {entry.family}
    </button>
  );
}

/**
 * Font picker used everywhere the app lets you choose a typeface: a searchable, category-grouped
 * dropdown where each font name is drawn in its own font. Replaces the plain <select> lists.
 */
export function FontSelect({ value, onChange }: Props) {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeFamily, setActiveFamily] = useState<string | null>(null);
  const [pos, setPos] = useState<{ left: number; top: number; width: number; maxHeight: number } | null>(null);
  const [themeVars, setThemeVars] = useState<Record<string, string>>({});
  const [listEl, setListEl] = useState<HTMLDivElement | null>(null);
  const [, force] = useState(0);

  // The trigger shows the current font in its own typeface too (preview for Google fonts).
  const currentGoogle = getGoogleFont(value);
  useEffect(() => {
    if (!currentGoogle || isPreviewLoaded(currentGoogle)) return;
    let cancelled = false;
    ensurePreviewLoaded(currentGoogle).then(() => {
      if (!cancelled) force((n) => n + 1);
    });
    return () => {
      cancelled = true;
    };
  }, [currentGoogle]);

  const groups = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return BASE_GROUPS;
    return BASE_GROUPS.map((g) => {
      const labelHit = g.label.toLowerCase().includes(q);
      return { label: g.label, entries: labelHit ? g.entries : g.entries.filter((e) => e.family.toLowerCase().includes(q)) };
    }).filter((g) => g.entries.length > 0);
  }, [query]);

  const flat = useMemo(() => groups.flatMap((g) => g.entries), [groups]);

  function reposition() {
    const btn = triggerRef.current;
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const width = Math.max(rect.width, 300);
    const left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8));
    const spaceBelow = window.innerHeight - rect.bottom - 12;
    const spaceAbove = rect.top - 12;
    const openUp = spaceBelow < 260 && spaceAbove > spaceBelow;
    const maxHeight = Math.max(200, Math.min(460, openUp ? spaceAbove : spaceBelow));
    setPos({ left, width, maxHeight, top: openUp ? rect.top - maxHeight - 4 : rect.bottom + 4 });
    const cs = getComputedStyle(btn);
    const vars: Record<string, string> = {};
    for (const v of THEME_VARS) vars[v] = cs.getPropertyValue(v);
    setThemeVars(vars);
  }

  useLayoutEffect(() => {
    if (!open) return;
    reposition();
    window.addEventListener("resize", reposition);
    return () => window.removeEventListener("resize", reposition);
  }, [open]);

  // Close on outside click / Escape.
  useEffect(() => {
    if (!open) return;
    function onDown(e: MouseEvent) {
      const t = e.target as Node;
      if (popRef.current?.contains(t) || triggerRef.current?.contains(t)) return;
      close();
    }
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  // On open: focus search, and scroll the current font into view.
  useEffect(() => {
    if (!open || !pos) return;
    searchRef.current?.focus({ preventScroll: true });
    const sel = listRef.current?.querySelector<HTMLElement>('[aria-selected="true"]');
    sel?.scrollIntoView({ block: "center" });
    // Only on the opening frame, not on every reposition.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, pos === null]);

  function close() {
    setOpen(false);
    setQuery("");
    setActiveFamily(null);
  }

  // Load the font BEFORE applying the change: text auto-fit measures with the chosen font, and the
  // canvas would otherwise flash the fallback typeface for a moment. (A few KB — near-instant.)
  async function pick(family: string) {
    close();
    triggerRef.current?.focus();
    await ensureFontLoaded(family);
    onChange(family);
  }

  function scrollActiveIntoView(family: string) {
    const el = listRef.current?.querySelector<HTMLElement>(`[data-family="${CSS.escape(family)}"]`);
    el?.scrollIntoView({ block: "nearest" });
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Escape") {
      e.preventDefault();
      close();
      triggerRef.current?.focus();
      return;
    }
    if (flat.length === 0) return;
    const idx = activeFamily ? flat.findIndex((f) => f.family === activeFamily) : -1;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const next = e.key === "ArrowDown" ? Math.min(flat.length - 1, idx + 1) : Math.max(0, idx < 0 ? 0 : idx - 1);
      setActiveFamily(flat[next].family);
      scrollActiveIntoView(flat[next].family);
    } else if (e.key === "Enter") {
      e.preventDefault();
      pick((idx >= 0 ? flat[idx] : flat[0]).family);
    }
  }

  const triggerStack = previewStack({ family: value, google: currentGoogle });

  return (
    <>
      <button ref={triggerRef} type="button" className={`fs-trigger ${open ? "open" : ""}`} onClick={() => (open ? close() : setOpen(true))} aria-haspopup="listbox" aria-expanded={open} title={value}>
        <span className="fs-trigger-name" style={{ fontFamily: triggerStack }}>
          {value}
        </span>
        <span className="fs-caret" aria-hidden="true">
          ▾
        </span>
      </button>

      {open &&
        pos &&
        createPortal(
          <div ref={popRef} className="fs-popover" style={{ ...(themeVars as React.CSSProperties), left: pos.left, top: pos.top, width: pos.width, maxHeight: pos.maxHeight }} onKeyDown={onKeyDown}>
            <input ref={searchRef} className="fs-search" type="text" placeholder={`Search ${GOOGLE_FONTS.length + BUILTIN_FONTS.length} fonts or categories…`} value={query} onChange={(e) => setQuery(e.target.value)} />
            <div
              className="fs-list"
              role="listbox"
              ref={(el) => {
                listRef.current = el;
                if (el !== listEl) setListEl(el);
              }}
            >
              {groups.length === 0 && <div className="fs-empty">No fonts match “{query}”.</div>}
              {groups.map((g) => (
                <div key={g.label} className="fs-group">
                  <div className="fs-group-label">
                    {g.label} <span>{g.entries.length}</span>
                  </div>
                  {g.entries.map((e) => (
                    <FontOption key={e.family} entry={e} selected={e.family === value} active={e.family === activeFamily} onPick={() => pick(e.family)} onHover={() => setActiveFamily(e.family)} scrollRoot={listEl} />
                  ))}
                </div>
              ))}
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
