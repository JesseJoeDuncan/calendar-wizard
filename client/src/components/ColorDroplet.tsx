import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { contrastRatio, hexToRgb, parseCssColor } from "../lib/colorUtil";
import { Icon } from "./Icon";
import "./ColorDroplet.css";

/** Below this contrast against the panel behind it, the droplet gets a thin outline so it can't vanish. */
const MIN_VISIBLE_CONTRAST = 1.6;

interface Props {
  value: string;
  onChange: (hex: string) => void;
  /** Droplet size in px — a touch larger than the neighbouring property icons so the color reads clearly. */
  size?: number;
  title?: string;
}

/** The background color actually showing behind `el` (the first ancestor with an opaque-ish background). */
function backgroundBehind(el: HTMLElement): [number, number, number] {
  for (let p: HTMLElement | null = el.parentElement; p; p = p.parentElement) {
    const c = parseCssColor(getComputedStyle(p).backgroundColor);
    if (c && c[3] > 0.6) return [c[0], c[1], c[2]];
  }
  return [255, 255, 255];
}

/**
 * The color-property icon, tinted with the property's own color — it doubles as the color's preview.
 * Clicking it opens the browser's color picker (a transparent native input sits on top). If the color
 * is nearly the same as the panel behind it, a thin outline keeps the droplet visible.
 */
export function ColorDroplet({ value, onChange, size = 19, title = "Pick a color" }: Props) {
  const ref = useRef<HTMLSpanElement>(null);
  const [weak, setWeak] = useState(false);
  const [themeTick, setThemeTick] = useState(0);

  // The panel behind can change without this component re-rendering (light/dark switch).
  useEffect(() => {
    const observer = new MutationObserver(() => setThemeTick((n) => n + 1));
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "class"] });
    return () => observer.disconnect();
  }, []);

  useLayoutEffect(() => {
    if (!ref.current) return;
    setWeak(contrastRatio(hexToRgb(value), backgroundBehind(ref.current)) < MIN_VISIBLE_CONTRAST);
  }, [value, themeTick]);

  return (
    <span ref={ref} className={`color-droplet ${weak ? "weak" : ""}`} style={{ width: size, height: size, color: value }} title={title}>
      <Icon name="color" size={size} />
      <input type="color" value={value} aria-label={title} onChange={(e) => onChange(e.target.value)} />
    </span>
  );
}
