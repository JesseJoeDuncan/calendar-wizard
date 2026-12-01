import { useState } from "react";
import { createPortal } from "react-dom";
import { proxiedImageUrl } from "../../lib/imageProxy";
import type { Resolution } from "../../lib/imageResolutions";
import type { ImageCandidate } from "../../types/calendar";
import "./ImageHoverPreview.css";

/** Tallest the preview gets, px. */
const PREVIEW_MAX_HEIGHT = 250;
/** Never let the preview touch the window edge. */
const EDGE = 8;

interface Props {
  candidate: ImageCandidate;
  /** The image's pixel size, when known — shown in the bottom-left corner. */
  resolution?: Resolution;
  /** Cursor position (viewport px) — the preview's top-left corner sits here. */
  x: number;
  y: number;
}

/** Whether black or white text reads better over the bottom-left corner of this image (sampled from the already-loaded thumbnail). */
function readableInkFor(img: HTMLImageElement): "white" | "black" {
  try {
    const w = 48;
    const h = Math.max(1, Math.round((w * img.naturalHeight) / img.naturalWidth));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return "white";
    ctx.drawImage(img, 0, 0, w, h);
    // the corner the label sits in: left ~40%, bottom ~16%
    const sx = 0;
    const sw = Math.max(1, Math.round(w * 0.4));
    const sh = Math.max(1, Math.round(h * 0.16));
    const data = ctx.getImageData(sx, h - sh, sw, sh).data;
    let sum = 0;
    for (let i = 0; i < data.length; i += 4) sum += 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
    return sum / (data.length / 4) / 255 > 0.55 ? "black" : "white";
  } catch {
    return "white";
  }
}

/**
 * A larger look at an image option while the cursor is over its thumbnail. Drawn at the image's own
 * aspect ratio, top-left corner at the cursor; if that would run off the window it slides back
 * inside. It ignores the pointer, so it never gets in the way of the thumbnails beneath it.
 */
export function ImageHoverPreview({ candidate, resolution, x, y }: Props) {
  const [ink, setInk] = useState<"white" | "black">("white");
  const ratio = candidate.aspectRatio > 0 ? candidate.aspectRatio : 3 / 2;
  const height = Math.min(PREVIEW_MAX_HEIGHT, window.innerHeight - EDGE * 2);
  const width = Math.min(height * ratio, window.innerWidth - EDGE * 2);
  const left = Math.max(EDGE, Math.min(x, window.innerWidth - width - EDGE));
  const top = Math.max(EDGE, Math.min(y, window.innerHeight - height - EDGE));

  return createPortal(
    <div className="img-hover-preview" style={{ left, top, width, height }}>
      {/* the thumbnail is already loaded, so something shows at once while the sharper version arrives */}
      <img className="img-hover-preview-thumb" src={proxiedImageUrl(candidate.thumbUrl)} alt="" onLoad={(e) => setInk(readableInkFor(e.currentTarget))} />
      <img className="img-hover-preview-full" src={proxiedImageUrl(candidate.fullUrl)} alt="" />
      {resolution && (
        <span className="img-hover-preview-res" style={{ color: ink }}>
          {resolution.width} x {resolution.height}
        </span>
      )}
    </div>,
    document.body
  );
}
