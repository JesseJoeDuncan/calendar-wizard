import { Fragment, useMemo } from "react";
import { Text } from "react-konva";
import { measureTextWidth } from "../../lib/textMeasure";

export interface RichWordTextProps {
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
  baseFontSize: number;
  wordSizes?: number[];
  /** Word indices (0-based) after which to force a line break, regardless of remaining width. */
  manualLineBreaks?: number[];
  fontFamily: string;
  fontStyle?: string;
  kerning: number;
  justify: "left" | "center" | "right";
  color: string;
  opacity?: number;
  dropShadowColor?: string;
  dropShadowBlur?: number;
  dropShadowOpacity?: number;
  /** Shadow position in px (right / down). */
  dropShadowOffsetX?: number;
  dropShadowOffsetY?: number;
  verticalAlign?: "top" | "middle" | "bottom";
  uppercase?: boolean;
  offsetX?: number;
  offsetY?: number;
  lineHeightMultiplier?: number;
  listening?: boolean;
  /** Outline around the glyphs; `outlineWidth` is the visible outer thickness in px (0 = none). */
  outlineColor?: string;
  outlineWidth?: number;
  /** Neon glow halo behind the glyphs; `glowSize` is its radius in px (0 = off), `glowOpacity` its intensity. */
  glowColor?: string;
  glowSize?: number;
  glowOpacity?: number;
}

/** Stacked blurs (relative to glowSize) that build the hot-core-to-soft-halo falloff of a neon tube. */
const GLOW_PASSES = [2, 1, 0.45];

interface PlacedWord {
  key: string;
  text: string;
  x: number;
  y: number;
  fontSize: number;
}

/**
 * Lays out text word-by-word so each word can carry its own font size, wrapping lines to fit
 * `width` and justifying/anchoring the resulting block within the given box. Konva's built-in
 * Text node has no notion of mixed sizes within one block, so each word renders as its own
 * Text node at a pre-measured position instead of relying on native wrapping.
 */
export function RichWordText({
  text,
  x,
  y,
  width,
  height,
  baseFontSize,
  wordSizes,
  manualLineBreaks,
  fontFamily,
  fontStyle = "bold",
  kerning,
  justify,
  color,
  opacity = 1,
  dropShadowColor = "black",
  dropShadowBlur = 5,
  dropShadowOpacity = 0.7,
  dropShadowOffsetX = 0,
  dropShadowOffsetY = 0,
  verticalAlign = "bottom",
  uppercase = false,
  offsetX = 0,
  offsetY = 0,
  lineHeightMultiplier = 1.08,
  listening = true,
  outlineColor = "#000000",
  outlineWidth = 0,
  glowColor = "#00e5ff",
  glowSize = 0,
  glowOpacity = 1,
}: RichWordTextProps) {
  const placed = useMemo<PlacedWord[]>(() => {
    // Words plus the whitespace run that follows each one. Extra spaces are kept as extra gap width
    // (a run of N spaces is N space-widths) instead of being collapsed to one; a trailing run after
    // the last word and any leading run are ignored, as before.
    const tokens = [...text.matchAll(/(\S+)(\s*)/g)];
    if (tokens.length === 0) return [];
    const rawWords = tokens.map((m) => m[1]);
    const gapCounts = tokens.map((m, i) => (i < tokens.length - 1 ? Math.max(1, m[2].length) : 1));
    const display = uppercase ? rawWords.map((w) => w.toUpperCase()) : rawWords;
    const sizes = display.map((_, i) => wordSizes?.[i] ?? baseFontSize);
    const gapWidths = sizes.map((size, i) => gapCounts[i] * (measureTextWidth(" ", size, fontFamily, fontStyle) + kerning));
    const wordWidths = display.map((w, i) => measureTextWidth(w, sizes[i], fontFamily, fontStyle) + kerning * Math.max(0, w.length - 1));

    // Greedy line wrap
    interface Line {
      words: { text: string; width: number; size: number; gapAfter: number }[];
      width: number;
      maxSize: number;
    }
    const lines: Line[] = [];
    let current: Line = { words: [], width: 0, maxSize: 0 };
    for (let i = 0; i < display.length; i++) {
      const w = wordWidths[i];
      const prev = current.words[current.words.length - 1];
      if (prev && current.width + prev.gapAfter + w > width) {
        lines.push(current);
        current = { words: [], width: 0, maxSize: 0 };
      }
      const last = current.words[current.words.length - 1];
      current.width = last ? current.width + last.gapAfter + w : w;
      current.words.push({ text: display[i], width: w, size: sizes[i], gapAfter: gapWidths[i] });
      current.maxSize = Math.max(current.maxSize, sizes[i]);
      if (manualLineBreaks?.includes(i)) {
        lines.push(current);
        current = { words: [], width: 0, maxSize: 0 };
      }
    }
    if (current.words.length > 0) lines.push(current);

    const lineHeights = lines.map((l) => l.maxSize * lineHeightMultiplier);
    const totalHeight = lineHeights.reduce((a, b) => a + b, 0);

    let startY: number;
    if (verticalAlign === "top") startY = y;
    else if (verticalAlign === "middle") startY = y + (height - totalHeight) / 2;
    else startY = y + height - totalHeight;
    startY += offsetY;

    const result: PlacedWord[] = [];
    let cursorY = startY;
    lines.forEach((line, li) => {
      let lineX: number;
      if (justify === "center") lineX = x + (width - line.width) / 2;
      else if (justify === "right") lineX = x + width - line.width;
      else lineX = x;
      lineX += offsetX;

      let cursorX = lineX;
      line.words.forEach((w, wi) => {
        result.push({ key: `${li}-${wi}`, text: w.text, x: cursorX, y: cursorY, fontSize: w.size });
        cursorX += w.width + w.gapAfter;
      });
      cursorY += lineHeights[li];
    });

    return result;
  }, [text, JSON.stringify(wordSizes), JSON.stringify(manualLineBreaks), baseFontSize, fontFamily, fontStyle, kerning, justify, uppercase, width, height, x, y, offsetX, offsetY, lineHeightMultiplier]);

  const glowOn = glowSize > 0 && glowOpacity > 0;
  const outlineOn = outlineWidth > 0;

  return (
    <>
      {placed.map((w) => (
        <Fragment key={w.key}>
          {glowOn &&
            GLOW_PASSES.map((mult) => (
              <Text
                key={mult}
                x={w.x}
                y={w.y}
                text={w.text}
                fontFamily={fontFamily}
                fontStyle={fontStyle}
                fontSize={w.fontSize}
                letterSpacing={kerning}
                fill={glowColor}
                // Node opacity scales the glyph AND its shadow together, so glowOpacity fades the whole
                // halo linearly (0 = gone, 1 = full) however many passes are stacked.
                opacity={opacity * Math.min(1, Math.max(0, glowOpacity))}
                listening={false}
                shadowColor={glowColor}
                shadowBlur={glowSize * mult}
                shadowOpacity={1}
              />
            ))}
          <Text
            x={w.x}
            y={w.y}
            text={w.text}
            fontFamily={fontFamily}
            fontStyle={fontStyle}
            fontSize={w.fontSize}
            letterSpacing={kerning}
            fill={color}
            // A stroke is centered on the glyph edge, so double the width and paint the fill back over
            // the inner half: the visible outline then sits entirely OUTSIDE the letterforms.
            stroke={outlineOn ? outlineColor : undefined}
            strokeWidth={outlineOn ? outlineWidth * 2 : 0}
            fillAfterStrokeEnabled={outlineOn}
            lineJoin="round"
            opacity={opacity}
            listening={listening}
            shadowColor={dropShadowColor}
            shadowBlur={dropShadowBlur}
            shadowOpacity={dropShadowOpacity}
            shadowOffsetX={dropShadowOffsetX}
            shadowOffsetY={dropShadowOffsetY}
          />
        </Fragment>
      ))}
    </>
  );
}
