import { useMemo } from "react";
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
  verticalAlign?: "top" | "middle" | "bottom";
  uppercase?: boolean;
  offsetX?: number;
  offsetY?: number;
  lineHeightMultiplier?: number;
  listening?: boolean;
}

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
  verticalAlign = "bottom",
  uppercase = false,
  offsetX = 0,
  offsetY = 0,
  lineHeightMultiplier = 1.08,
  listening = true,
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

  return (
    <>
      {placed.map((w) => (
        <Text
          key={w.key}
          x={w.x}
          y={w.y}
          text={w.text}
          fontFamily={fontFamily}
          fontStyle={fontStyle}
          fontSize={w.fontSize}
          letterSpacing={kerning}
          fill={color}
          opacity={opacity}
          listening={listening}
          shadowColor={dropShadowColor}
          shadowBlur={dropShadowBlur}
          shadowOpacity={dropShadowOpacity}
        />
      ))}
    </>
  );
}
