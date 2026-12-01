import type Konva from "konva";
import { useCallback, useEffect, useRef, useState } from "react";
import type { CalendarGeometry } from "../../lib/calendarGeometry";
import {
  DEFAULT_EXPORT_DPI,
  DEFAULT_JPG_QUALITY,
  DPI_OPTIONS,
  JPG_QUALITY_STEPS,
  PROJECT_EXTENSION,
  assembleProjectBlob,
  buildJpgBlob,
  buildPdfBlob,
  buildPngBlob,
  defaultBaseName,
  downloadBlob,
  formatBytes,
  loadProjectAssets,
  pixelSize,
  renderStageCanvas,
  sanitizeFilename,
  type PdfColorMode,
  type ProjectAssets,
} from "../../lib/exportEngine";
import type { CalendarLayout } from "../../lib/layoutEngine";
import type { Calendar } from "../../types/calendar";
import { ExportStage } from "../canvas/ExportStage";
import { Icon } from "../Icon";
import "./ExportModal.css";

type FileType = "jpg" | "png" | "pdf" | "calwiz";

const FILE_TYPES: { id: FileType; label: string; note: string; ext: string }[] = [
  { id: "jpg", label: "JPG", note: "Compressed image — easy to share", ext: "jpg" },
  { id: "png", label: "PNG", note: "Lossless image — larger files", ext: "png" },
  { id: "pdf", label: "PDF", note: "US Letter, 8.5 × 11 in", ext: "pdf" },
  { id: "calwiz", label: "CALWIZ Project File", note: "Editable project file, uploaded images included", ext: PROJECT_EXTENSION },
];

const DEFAULT_SELECTED: FileType[] = ["jpg", "pdf"];

interface Props {
  calendar: Calendar;
  layout: CalendarLayout;
  geometry: CalendarGeometry;
  onClose: () => void;
  /** Called after a successful export with the version number used, so the project can remember it. */
  onExported: (version: number) => void;
}

/**
 * The Export window. Renders the calendar off-screen at the chosen DPI, then encodes whichever file
 * types are ticked. File-size figures are measured from the real encoded output (not guessed) and
 * cached, so the number shown is what a download will actually be; the same bytes are reused on export.
 */
export function ExportModal({ calendar, layout, geometry, onClose, onExported }: Props) {
  const [selected, setSelected] = useState<Set<FileType>>(() => new Set(DEFAULT_SELECTED));
  const [dpi, setDpi] = useState<number>(DEFAULT_EXPORT_DPI);
  const [jpgQuality, setJpgQuality] = useState<number>(DEFAULT_JPG_QUALITY);
  const [pdfColor, setPdfColor] = useState<PdfColorMode>("rgb");
  const [version, setVersion] = useState<number>(() => (calendar.lastExportVersion ?? 0) + 1);
  const [customName, setCustomName] = useState<string | null>(null);

  const [stageReady, setStageReady] = useState(false);
  const [sizes, setSizes] = useState<Partial<Record<FileType, number>>>({});
  const [busyTypes, setBusyTypes] = useState<Set<FileType>>(new Set());
  const [exporting, setExporting] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [doneMessage, setDoneMessage] = useState<string | null>(null);

  const stageRef = useRef<Konva.Stage>(null);
  const renderRef = useRef<{ dpi: number; canvas: HTMLCanvasElement } | null>(null);
  const blobsRef = useRef(new Map<string, Promise<Blob>>());
  const assetsRef = useRef<Promise<ProjectAssets> | null>(null);
  const readyRef = useRef(false);
  readyRef.current = stageReady;

  const baseName = customName ?? defaultBaseName(calendar, version);
  const cleanName = sanitizeFilename(baseName) || defaultBaseName(calendar, version);
  const needsStage = selected.has("jpg") || selected.has("png") || selected.has("pdf");
  const px = pixelSize(dpi);

  // ---- cached rendering / encoding ----------------------------------------------------------

  const getCanvas = useCallback((): HTMLCanvasElement => {
    const stage = stageRef.current;
    if (!stage) throw new Error("The preview isn't ready yet.");
    if (renderRef.current?.dpi === dpi) return renderRef.current.canvas;
    blobsRef.current.clear(); // everything encoded at the previous resolution is stale
    const canvas = renderStageCanvas(stage, dpi);
    renderRef.current = { dpi, canvas };
    return canvas;
  }, [dpi]);

  const cached = useCallback((key: string, make: () => Promise<Blob>): Promise<Blob> => {
    let p = blobsRef.current.get(key);
    if (!p) {
      p = make();
      blobsRef.current.set(key, p);
      p.catch(() => blobsRef.current.delete(key));
    }
    return p;
  }, []);

  const getBlob = useCallback(
    (type: FileType): Promise<Blob> => {
      switch (type) {
        case "jpg":
          return cached(`jpg:${dpi}:${jpgQuality}`, () => buildJpgBlob(getCanvas(), jpgQuality, dpi));
        case "png":
          return cached(`png:${dpi}`, () => buildPngBlob(getCanvas(), dpi));
        case "pdf":
          return cached(`pdf:${dpi}:${pdfColor}`, () => buildPdfBlob(getCanvas(), pdfColor, cleanName));
        case "calwiz":
          return cached(`calwiz:${version}`, async () => {
            assetsRef.current ??= loadProjectAssets(calendar);
            return assembleProjectBlob(calendar, await assetsRef.current, version);
          });
      }
    },
    [cached, calendar, cleanName, dpi, getCanvas, jpgQuality, pdfColor, version]
  );

  // ---- live size estimates ------------------------------------------------------------------

  const selectedKey = [...selected].sort().join(",");
  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(async () => {
      for (const type of FILE_TYPES.map((t) => t.id).filter((t) => selected.has(t))) {
        if (cancelled) return;
        if (type !== "calwiz" && !readyRef.current) continue;
        setBusyTypes((b) => new Set(b).add(type));
        try {
          const blob = await getBlob(type);
          if (!cancelled) setSizes((s) => ({ ...s, [type]: blob.size }));
        } catch (err) {
          console.error(err);
          if (!cancelled) setError(err instanceof Error ? err.message : "Couldn't prepare that file.");
        } finally {
          if (!cancelled)
            setBusyTypes((b) => {
              const n = new Set(b);
              n.delete(type);
              return n;
            });
        }
      }
    }, 200); // debounce the quality slider / quick option changes
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedKey, dpi, jpgQuality, pdfColor, stageReady, getBlob]);

  // Numbers measured at another resolution mean nothing now.
  useEffect(() => {
    setSizes((s) => ({ calwiz: s.calwiz }));
  }, [dpi]);

  // Esc closes (unless mid-export).
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape" && !exporting) onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [exporting, onClose]);

  // ---- actions ------------------------------------------------------------------------------

  function toggleType(type: FileType) {
    setDoneMessage(null);
    setError(null);
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(type)) next.delete(type);
      else next.add(type);
      return next;
    });
  }

  async function handleExport() {
    setError(null);
    setDoneMessage(null);
    const types = FILE_TYPES.filter((t) => selected.has(t.id));
    try {
      const files: { name: string; blob: Blob }[] = [];
      for (let i = 0; i < types.length; i++) {
        setExporting(`Preparing ${types[i].label} (${i + 1} of ${types.length})…`);
        files.push({ name: `${cleanName}.${types[i].ext}`, blob: await getBlob(types[i].id) });
      }
      for (let i = 0; i < files.length; i++) {
        setExporting(`Saving ${files[i].name}…`);
        downloadBlob(files[i].blob, files[i].name);
        await new Promise((r) => setTimeout(r, 350)); // browsers drop back-to-back downloads
      }
      onExported(version);
      setDoneMessage(`Exported ${files.length} ${files.length === 1 ? "file" : "files"}: ${files.map((f) => f.name).join(", ")}`);
      setVersion((v) => v + 1);
    } catch (err) {
      console.error(err);
      setError(err instanceof Error ? err.message : "Export failed.");
    } finally {
      setExporting(null);
    }
  }

  // ---- display helpers ----------------------------------------------------------------------

  function sizeLabel(type: FileType): string {
    if (!selected.has(type)) return "";
    if (type !== "calwiz" && !stageReady) return "…";
    if (sizes[type] !== undefined && !busyTypes.has(type)) return `≈ ${formatBytes(sizes[type]!)}`;
    return "calculating…";
  }

  const versionOptions = Array.from({ length: Math.max(20, version + 5) }, (_, i) => i + 1);
  const canExport = selected.size > 0 && (!needsStage || stageReady) && !exporting;

  return (
    <div className="ex-overlay" onMouseDown={(e) => e.target === e.currentTarget && !exporting && onClose()}>
      <div className="ex-panel" role="dialog" aria-label="Export">
        <div className="ex-top">
          <h3>
            <Icon name="download_or_export" size={16} /> Export
          </h3>
          <button type="button" className="icon-btn" onClick={onClose} disabled={!!exporting} title="Close">
            <Icon name="close_window" size={14} />
          </button>
        </div>

        <div className="ex-body">
          <h4 className="ex-heading">File types</h4>
          <div className="ex-types">
            {FILE_TYPES.map((t) => (
              <div key={t.id} className={`ex-type ${selected.has(t.id) ? "on" : ""}`}>
                <label className="ex-type-head">
                  <input type="checkbox" checked={selected.has(t.id)} onChange={() => toggleType(t.id)} disabled={!!exporting} />
                  <span className="ex-type-text">
                    <span className="ex-type-name">{t.label}</span>
                    <span className="ex-type-note">{t.note}</span>
                  </span>
                  <span className="ex-type-size">{sizeLabel(t.id)}</span>
                </label>

                {t.id === "jpg" && selected.has("jpg") && (
                  <div className="ex-sub">
                    <div className="ex-sub-row">
                      <span className="ex-sub-label">Quality</span>
                      <input
                        type="range"
                        min={0}
                        max={JPG_QUALITY_STEPS.length - 1}
                        step={1}
                        value={JPG_QUALITY_STEPS.indexOf(jpgQuality as (typeof JPG_QUALITY_STEPS)[number])}
                        onChange={(e) => setJpgQuality(JPG_QUALITY_STEPS[Number(e.target.value)])}
                        disabled={!!exporting}
                        aria-label="JPG quality"
                      />
                      <span className="ex-sub-value">{jpgQuality}</span>
                    </div>
                    <div className="ex-ticks" aria-hidden="true">
                      {JPG_QUALITY_STEPS.map((q) => (
                        <span key={q} className={q === jpgQuality ? "cur" : ""} />
                      ))}
                    </div>
                  </div>
                )}

                {t.id === "pdf" && selected.has("pdf") && (
                  <div className="ex-sub">
                    <label className="ex-radio">
                      <input type="radio" name="pdf-color" checked={pdfColor === "rgb"} onChange={() => setPdfColor("rgb")} disabled={!!exporting} />
                      <span>
                        RGB (optimized for screens)
                        <small>Smaller file; best for viewing and sharing on screens.</small>
                      </span>
                    </label>
                    <label className="ex-radio">
                      <input type="radio" name="pdf-color" checked={pdfColor === "cmyk"} onChange={() => setPdfColor("cmyk")} disabled={!!exporting} />
                      <span>
                        CMYK (optimized for printing)
                        <small>Converted to ink values for print. Larger file; a simple conversion with no color profile.</small>
                      </span>
                    </label>
                  </div>
                )}
              </div>
            ))}
          </div>

          <div className="ex-grid">
            <label className="ex-field">
              <span>Resolution</span>
              <select value={dpi} onChange={(e) => setDpi(Number(e.target.value))} disabled={!!exporting}>
                {DPI_OPTIONS.map((d) => (
                  <option key={d} value={d}>
                    {d} DPI{d === DEFAULT_EXPORT_DPI ? " (standard print)" : ""}
                  </option>
                ))}
              </select>
              <small>
                {px.w.toLocaleString()} × {px.h.toLocaleString()} px{dpi >= 450 ? " — large; may be slow on some devices" : ""}. Applies to JPG, PNG and PDF.
              </small>
            </label>

            <label className="ex-field">
              <span>Version</span>
              <select value={version} onChange={(e) => setVersion(Number(e.target.value))} disabled={!!exporting}>
                {versionOptions.map((v) => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                ))}
              </select>
              <small>{calendar.lastExportVersion ? `Last exported as v${calendar.lastExportVersion}.` : "First export of this project."}</small>
            </label>
          </div>

          <label className="ex-field">
            <span>File name</span>
            <div className="ex-name-row">
              <input type="text" value={baseName} onChange={(e) => setCustomName(e.target.value)} disabled={!!exporting} spellCheck={false} />
              {customName !== null && (
                <button type="button" className="btn-ghost" onClick={() => setCustomName(null)} disabled={!!exporting} title="Go back to the standard NTCal name">
                  Reset
                </button>
              )}
            </div>
            <small>
              {selected.size > 0 ? FILE_TYPES.filter((t) => selected.has(t.id)).map((t) => `${cleanName}.${t.ext}`).join("  ·  ") : "Choose at least one file type."}
            </small>
          </label>

          {needsStage && !stageReady && <p className="ex-status">Preparing full-resolution images…</p>}
          {exporting && <p className="ex-status">{exporting}</p>}
          {error && <p className="ex-error">{error}</p>}
          {doneMessage && <p className="ex-done">✓ {doneMessage}</p>}
          {selected.size > 1 && !exporting && !doneMessage && <p className="ex-hint">Several files are saved one after another; your browser may ask to allow multiple downloads.</p>}
        </div>

        <div className="ex-footer">
          <button type="button" className="btn-ghost" onClick={onClose} disabled={!!exporting}>
            {doneMessage ? "Close" : "Cancel"}
          </button>
          <button type="button" className="btn-dl" onClick={handleExport} disabled={!canExport}>
            {exporting ? "Exporting…" : "Export"}
          </button>
        </div>
      </div>

      <ExportStage ref={stageRef} calendar={calendar} layout={layout} geometry={geometry} exportDpi={dpi} onReadyChange={setStageReady} />
    </div>
  );
}
