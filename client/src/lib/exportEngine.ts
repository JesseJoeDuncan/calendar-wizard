import type Konva from "konva";
import type { Calendar } from "../types/calendar";
import { setJpegDpi, setPngDpi } from "./imageMeta";
import { buildImagePdf, deflate, rgbaToCmyk } from "./pdfWriter";

/** The editor's canvas is 850×1100 units = a US Letter page at 100 DPI; exports scale that up. */
export const SOURCE_DPI = 100;
export const DEFAULT_EXPORT_DPI = 300;
export const DPI_OPTIONS = [150, 300, 450, 600] as const;
export const PAGE_W_IN = 8.5;
export const PAGE_H_IN = 11;

/** JPG quality steps offered in the Export window (11 steps). */
export const JPG_QUALITY_STEPS = [50, 55, 60, 65, 70, 75, 80, 85, 90, 95, 100] as const;
/** At 300 DPI the top step gives a ~6 MB file (95 is only ~2 MB), so 100 is the default for print-ready output. */
export const DEFAULT_JPG_QUALITY = 100;
/** RGB PDFs embed the page as a JPEG at this quality: visually clean, a fraction of the lossless size. */
export const PDF_RGB_JPEG_QUALITY = 95;

export type PdfColorMode = "rgb" | "cmyk";

export function pixelSize(dpi: number): { w: number; h: number } {
  return { w: Math.round(PAGE_W_IN * dpi), h: Math.round(PAGE_H_IN * dpi) };
}

// ---- rendering & encoding -----------------------------------------------------------------------

/** Renders the whole calendar at `dpi` into one canvas. */
export function renderStageCanvas(stage: Konva.Stage, dpi: number): HTMLCanvasElement {
  return stage.toCanvas({ pixelRatio: dpi / SOURCE_DPI });
}

export function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("The browser couldn't encode the image (it may be too large)."))), type, quality);
  });
}

/** JPG at `quality100` (50–100), tagged with its real resolution so editors and print dialogs read it as `dpi`, not 72. */
export async function buildJpgBlob(canvas: HTMLCanvasElement, quality100: number, dpi: number): Promise<Blob> {
  const raw = new Uint8Array(await (await canvasToBlob(canvas, "image/jpeg", quality100 / 100)).arrayBuffer());
  return new Blob([setJpegDpi(raw, dpi) as BlobPart], { type: "image/jpeg" });
}

export async function buildPngBlob(canvas: HTMLCanvasElement, dpi: number): Promise<Blob> {
  const raw = new Uint8Array(await (await canvasToBlob(canvas, "image/png")).arrayBuffer());
  return new Blob([setPngDpi(raw, dpi) as BlobPart], { type: "image/png" });
}

/**
 * RGB: the page image is stored as a high-quality JPEG (small, ideal for screens).
 * CMYK: the pixels are converted to CMYK ink values and stored losslessly (larger, for print). The
 * conversion is a plain formula with no ICC profile, so a print shop's workflow may still re-map colors.
 */
export async function buildPdfBlob(canvas: HTMLCanvasElement, mode: PdfColorMode, title: string): Promise<Blob> {
  const page = { widthIn: PAGE_W_IN, heightIn: PAGE_H_IN, title };
  if (mode === "rgb") {
    const jpeg = new Uint8Array(await (await canvasToBlob(canvas, "image/jpeg", PDF_RGB_JPEG_QUALITY / 100)).arrayBuffer());
    return new Blob([buildImagePdf({ width: canvas.width, height: canvas.height, colorSpace: "DeviceRGB", filter: "DCTDecode", data: jpeg }, page) as BlobPart], { type: "application/pdf" });
  }
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Couldn't read the rendered page.");
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  const cmyk = rgbaToCmyk(pixels, canvas.width * canvas.height);
  const compressed = await deflate(cmyk);
  return new Blob([buildImagePdf({ width: canvas.width, height: canvas.height, colorSpace: "DeviceCMYK", filter: "FlateDecode", data: compressed }, page) as BlobPart], { type: "application/pdf" });
}

// ---- project file (.calwiz) ---------------------------------------------------------------------

export const PROJECT_EXTENSION = "calwiz";
export const PROJECT_FORMAT = "calendar-wizard-project";
export const PROJECT_FORMAT_VERSION = 1;

export interface ProjectAsset {
  mime: string;
  base64: string;
}
export type ProjectAssets = Record<string, ProjectAsset>;

/** Files that live only on this app's server (uploads and cut-outs) — the ones a project file must carry along. TMDB images stay as links. */
const LOCAL_ASSET = /^\/(uploads|cache-images)\//;

export function collectLocalAssetUrls(value: unknown, out: Set<string> = new Set()): Set<string> {
  if (typeof value === "string") {
    if (LOCAL_ASSET.test(value)) out.add(value);
  } else if (Array.isArray(value)) {
    for (const v of value) collectLocalAssetUrls(v, out);
  } else if (value && typeof value === "object") {
    for (const v of Object.values(value)) collectLocalAssetUrls(v, out);
  }
  return out;
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "");
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

/** Downloads every server-local image the calendar references so they can be embedded in the project file. */
export async function loadProjectAssets(calendar: Calendar): Promise<ProjectAssets> {
  const assets: ProjectAssets = {};
  await Promise.all(
    [...collectLocalAssetUrls(calendar)].map(async (url) => {
      try {
        const res = await fetch(url);
        if (!res.ok) return;
        const blob = await res.blob();
        assets[url] = { mime: blob.type || "application/octet-stream", base64: await blobToBase64(blob) };
      } catch {
        // A missing file is simply left out; the calendar still references its URL.
      }
    })
  );
  return assets;
}

/**
 * The project file is plain JSON: the full calendar exactly as saved, plus the bytes of every
 * server-local image it uses (keyed by the URL the calendar refers to them by), so it carries
 * everything needed to rebuild the calendar elsewhere.
 */
export function assembleProjectBlob(calendar: Calendar, assets: ProjectAssets, exportVersion: number): Blob {
  const project = {
    format: PROJECT_FORMAT,
    formatVersion: PROJECT_FORMAT_VERSION,
    app: "Calendar Wizard",
    exportedAt: new Date().toISOString(),
    exportVersion,
    calendar,
    assets,
  };
  return new Blob([JSON.stringify(project)], { type: "application/json" });
}

// ---- names, downloads, formatting ---------------------------------------------------------------

/** NTCal.Winter27.v3 — season + last two digits of the year + version. */
export function defaultBaseName(calendar: Calendar, version: number): string {
  const season = calendar.season === "Custom" ? calendar.customSeasonLabel || "Custom" : calendar.season;
  const seasonPart = season.replace(/[^A-Za-z0-9]+/g, "") || "Custom";
  const yy = String(calendar.year).slice(-2);
  return `NTCal.${seasonPart}${yy}.v${version}`;
}

/** Strips characters that aren't allowed in file names on common systems. */
export function sanitizeFilename(name: string): string {
  const printable = Array.from(name)
    .filter((ch) => ch.charCodeAt(0) >= 32)
    .join("");
  return printable
    .replace(/[\\/:*?"<>|]+/g, "-")
    .trim()
    .replace(/[. ]+$/, "");
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 15000);
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  if (bytes < 100 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.round(bytes / (1024 * 1024))} MB`;
}
