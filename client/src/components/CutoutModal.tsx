import { useEffect, useRef, useState } from "react";
import useImage from "use-image";
import { Icon } from "./Icon";
import { CutoutAutoPreview } from "./canvas/CutoutAutoPreview";
import { CutoutLassoStage } from "./canvas/CutoutLassoStage";
import { api, type CutoutHistoryEntry, type RemoveBgUsage } from "../lib/api";
import { compositeCutout, seedRegionsFromAlphaImage, type CutoutRegion } from "../lib/cutoutCompositing";
import { proxiedImageUrl } from "../lib/imageProxy";
import "./CutoutModal.css";

interface Props {
  /** The card's own (unproxied) base image URL — passed straight through to the server for Auto Cut-out, and proxied client-side for display/compositing. */
  sourceUrl: string;
  onClose: () => void;
  onAdd: (cutoutImageUrl: string) => void;
}

type Mode = "idle" | "manual" | "auto";
type WarningReason = "duplicate" | "lowUsage";

const USAGE_WARNING_THRESHOLD = 10;

/**
 * The Subject Cut-out popup: a large preview of the card's full uncropped image, with Manual and
 * Auto cut-out tools in the left panel. Either path ends the same way — a plain RGBA PNG cutout,
 * pixel-aligned to the source image — handed back via onAdd for the caller to wrap into a
 * CutoutElement (see lib/specialElementDefaults.ts's makeCutoutElement).
 */
export function CutoutModal({ sourceUrl, onClose, onAdd }: Props) {
  const [img] = useImage(proxiedImageUrl(sourceUrl), "anonymous");
  const containerRef = useRef<HTMLDivElement>(null);
  const [containerSize, setContainerSize] = useState({ w: 800, h: 560 });

  const [mode, setMode] = useState<Mode>("idle");
  const [regions, setRegions] = useState<CutoutRegion[]>([]);
  const [seedRegions, setSeedRegions] = useState<CutoutRegion[]>([]);
  const [lassoKey, setLassoKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [usage, setUsage] = useState<RemoveBgUsage | null>(null);
  const [autoResult, setAutoResult] = useState<{ url: string } | null>(null);
  const [autoImg] = useImage(autoResult ? proxiedImageUrl(autoResult.url) : "", "anonymous");
  const [history, setHistory] = useState<CutoutHistoryEntry[]>([]);
  const [warningReasons, setWarningReasons] = useState<WarningReason[]>([]);

  useEffect(() => {
    api.getRemoveBgUsage().then(setUsage).catch(() => {});
    api
      .getCutoutHistory(sourceUrl)
      .then((r) => setHistory(r.entries))
      .catch(() => {});
  }, [sourceUrl]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const observer = new ResizeObserver((entries) => {
      const box = entries[0].contentRect;
      setContainerSize({ w: box.width, h: box.height });
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Clicking "Manual Cut-out" while an auto result is active seeds the lasso tool with that result's
  // traced contours, so it becomes an editable starting point (add/subtract) instead of a do-over.
  // Re-clicking while already in manual mode is a no-op — it shouldn't blow away in-progress work.
  function handleManualClick() {
    if (mode === "manual") return;
    if (mode === "auto" && autoImg && img) {
      setSeedRegions(seedRegionsFromAlphaImage(autoImg, img.naturalWidth, img.naturalHeight));
    } else {
      setSeedRegions([]);
    }
    setLassoKey((k) => k + 1);
    setMode("manual");
    setError(null);
  }

  function loadHistoryEntry(entry: CutoutHistoryEntry) {
    setError(null);
    if (entry.kind === "manual" && entry.regions) {
      setSeedRegions(entry.regions);
      setLassoKey((k) => k + 1);
      setMode("manual");
    } else {
      setAutoResult({ url: entry.url });
      setMode("auto");
    }
  }

  async function runAutoCutout() {
    setMode("auto");
    setAutoResult(null);
    setError(null);
    setBusy(true);
    try {
      const res = await api.autoCutout(sourceUrl);
      setAutoResult({ url: res.cutoutUrl });
      setUsage(res.usage);
      setHistory(res.history);
    } catch (err) {
      console.error(err);
      setError("Auto cut-out failed. Check that the server's remove.bg API key is configured.");
    } finally {
      setBusy(false);
    }
  }

  function handleAutoClick() {
    const reasons: WarningReason[] = [];
    if (history.some((h) => h.kind === "auto")) reasons.push("duplicate");
    const remaining = usage ? usage.limit - usage.used : null;
    if (remaining !== null && remaining <= USAGE_WARNING_THRESHOLD) reasons.push("lowUsage");
    if (reasons.length > 0) {
      setWarningReasons(reasons);
      return;
    }
    runAutoCutout();
  }

  async function handleAdd() {
    setError(null);
    if (mode === "auto" && autoResult) {
      onAdd(autoResult.url);
      return;
    }
    if (mode === "manual" && regions.length > 0 && img) {
      setBusy(true);
      try {
        // Preferred: the server re-cuts the outlines from the full-size photo (sharp at print resolution).
        // Fallback: composite from the editor's smaller working copy right here, as before.
        let url: string;
        try {
          ({ url } = await api.manualCutout(sourceUrl, regions, img.naturalWidth, img.naturalHeight));
        } catch (serverErr) {
          console.warn("Server-side cut-out failed; compositing in the browser instead", serverErr);
          const blob = await compositeCutout(img, regions);
          ({ url } = await api.uploadImage(new File([blob], "cutout.png", { type: "image/png" })));
        }
        api
          .addCutoutHistory(sourceUrl, { url, kind: "manual", regions })
          .then((r) => setHistory(r.entries))
          .catch(() => {});
        onAdd(url);
      } catch (err) {
        console.error(err);
        setError("Couldn't save the cutout — try again.");
      } finally {
        setBusy(false);
      }
    }
  }

  const canAdd = (mode === "manual" && regions.length > 0) || (mode === "auto" && !!autoResult);
  const remaining = usage ? Math.max(0, usage.limit - usage.used) : null;
  const resetMonthLabel = usage ? new Date(usage.resetsAt).toLocaleDateString(undefined, { month: "long" }) : "";

  return (
    <div className="cutout-overlay">
      <div className="cutout-panel">
        <div className="cutout-top">
          <h3>
            <Icon name="cut_out" size={16} /> Subject Cut-out
          </h3>
          <button type="button" className="icon-btn" onClick={onClose} title="Close">
            <Icon name="close_window" size={14} />
          </button>
        </div>

        <div className="cutout-body">
          <div className="cutout-left">
            <button type="button" className={`cutout-tool-btn ${mode === "manual" ? "sel" : ""}`} onClick={handleManualClick} disabled={!img}>
              <Icon name="cut_out" size={18} />
              <span>Manual Cut-out</span>
            </button>
            {mode === "manual" && (
              <p className="cutout-hint">
                Click to place points around the subject. Click near the start point (or press Enter) to close the shape — Esc cancels it. Once a shape is closed, hold{" "}
                <b>Shift</b> and click a new point to add another region, or <b>Alt</b> to subtract one. Scroll to zoom.
              </p>
            )}

            <button type="button" className={`cutout-tool-btn ${mode === "auto" ? "sel" : ""}`} onClick={handleAutoClick} disabled={!img || busy}>
              <Icon name="auto_cut_out" size={18} />
              <span>Auto Cut-out</span>
            </button>
            <div className="cutout-usage">
              {remaining !== null ? `${remaining} of ${usage!.limit} Auto Cut-out uses remaining until ${resetMonthLabel} 20th` : "Checking remove.bg usage…"}
            </div>

            {error && <div className="cutout-error">{error}</div>}

            {history.length > 0 && (
              <div className="cutout-history">
                <div className="cutout-history-label">Previous cut-outs</div>
                <div className="cutout-history-grid">
                  {history.map((h) => (
                    <button key={h.id} type="button" className="cutout-history-thumb" onClick={() => loadHistoryEntry(h)} title={h.kind === "auto" ? "Auto cut-out" : "Manual cut-out"}>
                      <img src={proxiedImageUrl(h.url)} alt="" />
                      {h.kind === "auto" && (
                        <span className="cutout-history-badge">
                          <Icon name="special_effect" size={10} />
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="cutout-main" ref={containerRef}>
            {!img && <div className="cutout-loading">Loading image…</div>}

            {img && mode !== "auto" && (
              <CutoutLassoStage
                key={lassoKey}
                img={img}
                containerW={containerSize.w}
                containerH={containerSize.h}
                initialRegions={seedRegions}
                onRegionsChange={setRegions}
                onActivate={() => setMode("manual")}
              />
            )}

            {mode === "auto" && (
              <>
                {busy && <div className="cutout-loading">Removing background…</div>}
                {!busy && autoImg && img && <CutoutAutoPreview bgImg={img} fgImg={autoImg} containerW={containerSize.w} containerH={containerSize.h} />}
              </>
            )}
          </div>
        </div>

        <div className="cutout-footer">
          <button type="button" className="btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="btn-dl" disabled={!canAdd || busy} onClick={handleAdd}>
            {busy ? "Working…" : "Add cut-out to movie card"}
          </button>
        </div>
      </div>

      {warningReasons.length > 0 && (
        <div className="cutout-warning-overlay">
          <div className="cutout-warning-panel">
            <Icon name="warning" size={22} />
            {warningReasons.includes("duplicate") && <p>You've already made an auto cut-out from this image before — see the thumbnails on the left.</p>}
            {warningReasons.includes("lowUsage") && (
              <p>
                Only <b>{remaining}</b> remove.bg {remaining === 1 ? "use" : "uses"} left this month.
              </p>
            )}
            <p className="cutout-warning-subtle">Resets {resetMonthLabel} 20th.</p>
            <div className="cutout-warning-actions">
              <button type="button" className="btn-ghost" onClick={() => setWarningReasons([])}>
                Cancel
              </button>
              <button
                type="button"
                className="btn-dl"
                onClick={() => {
                  setWarningReasons([]);
                  runAutoCutout();
                }}
              >
                Proceed
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
