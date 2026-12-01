import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const HISTORY_DIR = path.resolve("data/cutout-history");

export interface CutoutHistoryEntry {
  id: string;
  /** The cutout PNG's own URL (either a /cache-images/... remove.bg result or a /uploads/... manual composite). */
  url: string;
  kind: "auto" | "manual";
  /** Only present for "manual" entries — the exact regions drawn, so a thumbnail click can reload them for further editing. */
  regions?: { mode: "add" | "subtract"; points: number[] }[];
  createdAt: string;
}

function historyFile(sourceUrl: string): string {
  const hash = createHash("sha1").update(sourceUrl).digest("hex");
  return path.join(HISTORY_DIR, `${hash}.json`);
}

export async function getCutoutHistory(sourceUrl: string): Promise<CutoutHistoryEntry[]> {
  try {
    const raw = await readFile(historyFile(sourceUrl), "utf-8");
    return JSON.parse(raw) as CutoutHistoryEntry[];
  } catch {
    return [];
  }
}

async function writeHistory(sourceUrl: string, entries: CutoutHistoryEntry[]): Promise<void> {
  await mkdir(HISTORY_DIR, { recursive: true });
  await writeFile(historyFile(sourceUrl), JSON.stringify(entries));
}

/** Points an existing entry at a new cutout file (e.g. the full-resolution version replacing a low-res one), dropping any duplicate that results. */
export async function replaceCutoutHistoryUrl(sourceUrl: string, oldUrl: string, newUrl: string): Promise<void> {
  const entries = await getCutoutHistory(sourceUrl);
  if (!entries.some((e) => e.url === oldUrl)) return;
  const updated: CutoutHistoryEntry[] = [];
  for (const e of entries) {
    const next = e.url === oldUrl ? { ...e, url: newUrl } : e;
    if (!updated.some((u) => u.url === next.url)) updated.push(next);
  }
  await writeHistory(sourceUrl, updated);
}

/** Appends a new history entry, unless an entry with the exact same cutout URL is already recorded (e.g. a remove.bg cache hit reusing a prior result). Returns the full updated list either way. */
export async function addCutoutHistoryEntry(sourceUrl: string, entry: Omit<CutoutHistoryEntry, "id" | "createdAt">): Promise<CutoutHistoryEntry[]> {
  const entries = await getCutoutHistory(sourceUrl);
  if (entries.some((e) => e.url === entry.url)) return entries;
  entries.push({ ...entry, id: randomUUID(), createdAt: new Date().toISOString() });
  await writeHistory(sourceUrl, entries);
  return entries;
}
