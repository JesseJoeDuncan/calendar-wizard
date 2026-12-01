/**
 * A minimal single-page, single-image PDF writer. It exists because the export needs a true CMYK
 * option (jsPDF can only embed RGB/grey images): the page is one full-bleed image XObject, stored
 * either as a ready-made JPEG (DCTDecode, RGB) or as raw deflated samples (FlateDecode, RGB/CMYK).
 * Pure functions on bytes — no DOM — so it can be exercised outside the browser.
 */

export interface PdfImage {
  /** Pixel dimensions of the image data. */
  width: number;
  height: number;
  colorSpace: "DeviceRGB" | "DeviceCMYK";
  /** DCTDecode: `data` is a complete JPEG file. FlateDecode: `data` is zlib-compressed raw samples. */
  filter: "DCTDecode" | "FlateDecode";
  data: Uint8Array;
}

export interface PdfPage {
  widthIn: number;
  heightIn: number;
  title?: string;
}

const enc = new TextEncoder();

/** Escapes a string for use inside a PDF literal string; non-ASCII is dropped (the Info title is cosmetic). */
function pdfString(s: string): string {
  return s.replace(/[^\x20-\x7e]/g, "").replace(/([\\()])/g, "\\$1");
}

export function buildImagePdf(img: PdfImage, page: PdfPage): Uint8Array {
  const pageW = +(page.widthIn * 72).toFixed(2);
  const pageH = +(page.heightIn * 72).toFixed(2);

  const chunks: Uint8Array[] = [];
  let offset = 0;
  const offsets: number[] = [];
  const push = (x: string | Uint8Array) => {
    const bytes = typeof x === "string" ? enc.encode(x) : x;
    chunks.push(bytes);
    offset += bytes.length;
  };
  const beginObject = (n: number) => {
    offsets[n] = offset;
    push(`${n} 0 obj\n`);
  };

  // Header + a binary comment so transfer tools treat the file as binary.
  push("%PDF-1.4\n");
  push(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));

  beginObject(1);
  push("<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");

  beginObject(2);
  push("<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n");

  beginObject(3);
  push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW} ${pageH}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n`);

  beginObject(4);
  push(
    `<< /Type /XObject /Subtype /Image /Width ${img.width} /Height ${img.height} /ColorSpace /${img.colorSpace} /BitsPerComponent 8 /Filter /${img.filter} /Length ${img.data.length} >>\nstream\n`
  );
  push(img.data);
  push("\nendstream\nendobj\n");

  const content = `q\n${pageW} 0 0 ${pageH} 0 0 cm\n/Im0 Do\nQ\n`;
  beginObject(5);
  push(`<< /Length ${content.length} >>\nstream\n${content}endstream\nendobj\n`);

  beginObject(6);
  push(`<< /Title (${pdfString(page.title ?? "Calendar")}) /Producer (Calendar Wizard) >>\nendobj\n`);

  const xrefOffset = offset;
  let xref = "xref\n0 7\n0000000000 65535 f \n";
  for (let n = 1; n <= 6; n++) xref += `${String(offsets[n]).padStart(10, "0")} 00000 n \n`;
  push(xref);
  push(`trailer\n<< /Size 7 /Root 1 0 R /Info 6 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`);

  const out = new Uint8Array(offset);
  let at = 0;
  for (const c of chunks) {
    out.set(c, at);
    at += c.length;
  }
  return out;
}

/** zlib-compresses bytes — the exact format PDF's FlateDecode expects. Uses the browser's (and Node's) built-in CompressionStream. */
export async function deflate(data: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([data as BlobPart]).stream().pipeThrough(new CompressionStream("deflate"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/**
 * Converts RGBA pixels (as from canvas getImageData) to interleaved 8-bit CMYK, 255 = full ink.
 * A plain, profile-less conversion: K takes the darkness of the brightest channel and C/M/Y carry
 * the remaining color (so neutral greys and blacks print in black ink alone). Semi-transparent
 * pixels are composited over white first, as paper would show.
 */
export function rgbaToCmyk(rgba: Uint8ClampedArray | Uint8Array, pixelCount: number): Uint8Array {
  const out = new Uint8Array(pixelCount * 4);
  for (let i = 0, j = 0; i < pixelCount; i++, j += 4) {
    const a = rgba[j + 3];
    let r = rgba[j];
    let g = rgba[j + 1];
    let b = rgba[j + 2];
    if (a < 255) {
      const inv = 255 - a;
      r = (r * a + 255 * inv) / 255;
      g = (g * a + 255 * inv) / 255;
      b = (b * a + 255 * inv) / 255;
    }
    const max = Math.max(r, g, b);
    const o = i * 4;
    if (max <= 0) {
      out[o + 3] = 255; // pure black: K only
    } else {
      out[o] = Math.round(((max - r) / max) * 255);
      out[o + 1] = Math.round(((max - g) / max) * 255);
      out[o + 2] = Math.round(((max - b) / max) * 255);
      out[o + 3] = Math.round(255 - max);
    }
  }
  return out;
}
