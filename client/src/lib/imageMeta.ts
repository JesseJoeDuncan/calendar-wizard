/**
 * Browsers encode canvas JPEGs/PNGs with no resolution tag, so an "export at 300 DPI" would open
 * as 72 DPI in image editors and print dialogs (a 2550 px-wide image reading as 35 inches wide).
 * These stamp the real density into the encoded bytes. Pure functions on bytes.
 */

/** Sets the JFIF density to `dpi` (inserting a JFIF header if the encoder wrote none). */
export function setJpegDpi(bytes: Uint8Array, dpi: number): Uint8Array {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return bytes; // not a JPEG
  const d = Math.min(0xffff, Math.max(1, Math.round(dpi)));
  const hasJfif = bytes[2] === 0xff && bytes[3] === 0xe0 && bytes[6] === 0x4a && bytes[7] === 0x46 && bytes[8] === 0x49 && bytes[9] === 0x46 && bytes[10] === 0x00;
  if (hasJfif) {
    const out = bytes.slice();
    out[13] = 1; // units: dots per inch
    out[14] = d >> 8;
    out[15] = d & 0xff;
    out[16] = d >> 8;
    out[17] = d & 0xff;
    return out;
  }
  const app0 = new Uint8Array([0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x01, d >> 8, d & 0xff, d >> 8, d & 0xff, 0x00, 0x00]);
  const out = new Uint8Array(bytes.length + app0.length);
  out.set(bytes.subarray(0, 2), 0);
  out.set(app0, 2);
  out.set(bytes.subarray(2), 2 + app0.length);
  return out;
}

let crcTable: Uint32Array | null = null;
function crc32(data: Uint8Array): number {
  if (!crcTable) {
    crcTable = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      crcTable[n] = c >>> 0;
    }
  }
  let crc = 0xffffffff;
  for (let i = 0; i < data.length; i++) crc = crcTable[(crc ^ data[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

/** Inserts a pHYs chunk (pixels per metre) right after IHDR, replacing any existing one. */
export function setPngDpi(bytes: Uint8Array, dpi: number): Uint8Array {
  const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (bytes.length < 33 || sig.some((b, i) => bytes[i] !== b)) return bytes; // not a PNG
  const ihdrEnd = 8 + 12 + 13; // signature + (length+type+crc) + IHDR data
  const ppm = Math.round(dpi / 0.0254);

  // Drop an existing pHYs, if any.
  let rest = bytes.subarray(ihdrEnd);
  let pos = 0;
  while (pos + 12 <= rest.length) {
    const len = ((rest[pos] << 24) | (rest[pos + 1] << 16) | (rest[pos + 2] << 8) | rest[pos + 3]) >>> 0;
    const type = String.fromCharCode(rest[pos + 4], rest[pos + 5], rest[pos + 6], rest[pos + 7]);
    if (type === "IDAT") break;
    if (type === "pHYs") {
      const trimmed = new Uint8Array(rest.length - (len + 12));
      trimmed.set(rest.subarray(0, pos), 0);
      trimmed.set(rest.subarray(pos + len + 12), pos);
      rest = trimmed;
      break;
    }
    pos += len + 12;
  }

  const chunk = new Uint8Array(21);
  const view = new DataView(chunk.buffer);
  view.setUint32(0, 9);
  chunk.set([0x70, 0x48, 0x59, 0x73], 4); // "pHYs"
  view.setUint32(8, ppm);
  view.setUint32(12, ppm);
  chunk[16] = 1; // unit: metre
  view.setUint32(17, crc32(chunk.subarray(4, 17)));

  const out = new Uint8Array(ihdrEnd + chunk.length + rest.length);
  out.set(bytes.subarray(0, ihdrEnd), 0);
  out.set(chunk, ihdrEnd);
  out.set(rest, ihdrEnd + chunk.length);
  return out;
}
