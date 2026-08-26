function hexToHsl(hex: string): { h: number; s: number; l: number } {
  const clean = hex.replace("#", "");
  const full = clean.length === 3 ? clean.split("").map((c) => c + c).join("") : clean;
  const n = parseInt(full, 16) || 0;
  const r = ((n >> 16) & 255) / 255;
  const g = ((n >> 8) & 255) / 255;
  const b = (n & 255) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return { h: 0, s: 0, l };
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h: number;
  if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return { h: h / 6, s, l };
}

function hueToChannel(p: number, q: number, t: number): number {
  let tt = t;
  if (tt < 0) tt += 1;
  if (tt > 1) tt -= 1;
  if (tt < 1 / 6) return p + (q - p) * 6 * tt;
  if (tt < 1 / 2) return q;
  if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
  return p;
}

// The bundled ribbon art's opaque greyscale pixels cluster tightly in a narrow band (measured from
// the source PNGs' histogram: roughly 150-210 of 255), not the full 0-255 range. Centering the
// colorize mapping on that band's own midpoint, rather than on the source brightness directly, means
// the deviation from the target color reflects only the art's own shading contrast — not an
// unrelated offset baked into the source art's baseline brightness.
const SOURCE_MEAN_BRIGHTNESS = 0.705;

/**
 * Builds a Konva custom filter that recolors a greyscale image to the target color while keeping its
 * shading visible: each pixel's lightness is the target color's own lightness, nudged up or down by
 * how much that pixel's brightness deviates from the source art's mean brightness. That keeps the
 * dominant, most-common tone matching the picked color closely (unlike mapping brightness straight to
 * lightness, which ignores the target's lightness entirely and can render far lighter or darker than
 * intended), while highlights/shadows still lighten/darken around it for visible texture.
 */
export function makeColorizeFilter(hex: string): (imageData: ImageData) => void {
  const { h, s, l: targetL } = hexToHsl(hex);
  return function colorize(imageData: ImageData) {
    const data = imageData.data;
    for (let i = 0; i < data.length; i += 4) {
      const v = data[i] / 255; // greyscale source: r === g === b
      const l = Math.min(1, Math.max(0, targetL + (v - SOURCE_MEAN_BRIGHTNESS)));
      const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
      const p = 2 * l - q;
      data[i] = Math.round(hueToChannel(p, q, h + 1 / 3) * 255);
      data[i + 1] = Math.round(hueToChannel(p, q, h) * 255);
      data[i + 2] = Math.round(hueToChannel(p, q, h - 1 / 3) * 255);
    }
  };
}
