/**
 * A minimal single-page, single-image PDF writer: the page is one full-bleed RGB image, stored as a
 * ready-made JPEG (DCTDecode). Pure functions on bytes — no DOM — so it can be exercised outside the browser.
 */

export interface PdfImage {
  /** Pixel dimensions of the JPEG. */
  width: number;
  height: number;
  /** A complete JPEG file. */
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
    `<< /Type /XObject /Subtype /Image /Width ${img.width} /Height ${img.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${img.data.length} >>\nstream\n`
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
