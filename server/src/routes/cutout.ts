import { Router } from "express";
import multer from "multer";
import path from "node:path";
import { autoCutoutFromUrl, cutoutFromSource } from "../lib/cutout.js";
import { getRemoveBgUsage } from "../lib/removeBgUsage.js";
import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { addCutoutHistoryEntry, getCutoutHistory } from "../lib/cutoutHistory.js";
import { compositeRegions, readHiResSourceBytes, type CutoutRegion } from "../lib/cutoutRefine.js";
import { uploadsDir } from "./images.js";

export const cutoutRouter = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 15 * 1024 * 1024 } });

// Subject Cut-out special element's "Auto Cut-out" button — see lib/cutout.ts's autoCutoutFromUrl.
cutoutRouter.get("/usage", async (_req, res) => {
  res.json(await getRemoveBgUsage());
});

// Previous cutout attempts for a given source image (both auto and manual), shown as thumbnails.
cutoutRouter.get("/history", async (req, res) => {
  const url = req.query.url;
  if (typeof url !== "string") {
    res.status(400).json({ error: "Missing url" });
    return;
  }
  res.json({ entries: await getCutoutHistory(url) });
});

// Manual cutouts are composited client-side and uploaded through the generic /api/images/upload
// endpoint, so they need an explicit call to register into history (the auto path does this itself).
cutoutRouter.post("/history", async (req, res) => {
  const { sourceUrl, url, kind, regions } = req.body as {
    sourceUrl?: string;
    url?: string;
    kind?: "auto" | "manual";
    regions?: { mode: "add" | "subtract"; points: number[] }[];
  };
  if (!sourceUrl || !url || !kind) {
    res.status(400).json({ error: "Missing sourceUrl, url, or kind" });
    return;
  }
  const entries = await addCutoutHistoryEntry(sourceUrl, { url, kind, regions });
  res.json({ entries });
});

// Manual (lasso) cut-outs: the client sends the outlines it drew (in the editor's working-copy pixels)
// and the server re-cuts them from the full-size photo, so the result matches the photo's sharpness.
cutoutRouter.post("/manual", async (req, res) => {
  const { sourceUrl, regions, width, height } = req.body as { sourceUrl?: string; regions?: CutoutRegion[]; width?: number; height?: number };
  const validRegions =
    Array.isArray(regions) &&
    regions.length > 0 &&
    regions.every((r) => (r.mode === "add" || r.mode === "subtract") && Array.isArray(r.points) && r.points.length >= 6 && r.points.length <= 200000 && r.points.every((n) => Number.isFinite(n)));
  if (!sourceUrl || !validRegions || !Number.isFinite(width) || !Number.isFinite(height) || width! <= 0 || height! <= 0) {
    res.status(400).json({ error: "Missing or invalid sourceUrl, regions, width, or height" });
    return;
  }
  try {
    const png = await compositeRegions(await readHiResSourceBytes(sourceUrl), regions!, width!, height!);
    await mkdir(uploadsDir(), { recursive: true });
    const name = `${createHash("sha1").update(png).digest("hex")}.png`;
    await writeFile(path.join(uploadsDir(), name), png);
    res.json({ url: `/uploads/${name}` });
  } catch (err) {
    console.error(err);
    res.status(502).json({ error: "Manual cutout failed" });
  }
});

cutoutRouter.post("/auto", async (req, res) => {
  const { url } = req.body as { url?: string };
  if (!url) {
    res.status(400).json({ error: "Missing url" });
    return;
  }
  try {
    const result = await autoCutoutFromUrl(url);
    res.json(result);
  } catch (err) {
    console.error(err);
    res.status(502).json({ error: "Auto cutout failed" });
  }
});

cutoutRouter.post("/from-url", async (req, res) => {
  const { url } = req.body as { url?: string };
  if (!url) {
    res.status(400).json({ error: "Missing url" });
    return;
  }
  try {
    const { cutoutPath } = await cutoutFromSource(url);
    res.json({ cutoutUrl: `/cache-images/${path.basename(cutoutPath)}` });
  } catch (err) {
    console.error(err);
    res.status(502).json({ error: "Cutout failed" });
  }
});

cutoutRouter.post("/from-upload", upload.single("image"), async (req, res) => {
  if (!req.file) {
    res.status(400).json({ error: "Missing image file" });
    return;
  }
  try {
    const { cutoutPath } = await cutoutFromSource(req.file.buffer);
    res.json({ cutoutUrl: `/cache-images/${path.basename(cutoutPath)}` });
  } catch (err) {
    console.error(err);
    res.status(502).json({ error: "Cutout failed" });
  }
});
