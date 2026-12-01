/**
 * One-off migration: replaces the low-resolution cut-outs already used in saved calendars with
 * full-resolution ones (see lib/cutoutRefine.ts).
 *
 *   node dist/scripts/upgradeCutouts.js            dry run — reports what it WOULD do, changes nothing
 *   node dist/scripts/upgradeCutouts.js --apply    does it (after backing up calendars + cut-out history)
 *   ... --apply --limit 3                          works on at most 3 cut-outs per run, then stops (re-run until done).
 *                                                  Use on small servers: memory is returned to the OS between runs.
 *
 * Run from the server directory (paths are relative to ./data). Safe to re-run: upgraded cut-outs are
 * skipped, and each upgraded cut-out remembers its original file in `originalImageUrl`.
 *
 * A cut-out is only upgraded if it is verified to belong to its card's current photo (its pixels are
 * compared with the photo) — re-cutting a DIFFERENT photo would silently change what the card shows.
 */
import { createHash } from "node:crypto";
import { copyFile, mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { getCutoutHistory, replaceCutoutHistoryUrl } from "../lib/cutoutHistory.js";
import { CACHE_DIR, compositeRegions, orientedSize, readHiResSourceBytes, readSourceBytes, refineFromMask, verifyPairing } from "../lib/cutoutRefine.js";

const APPLY = process.argv.includes("--apply");
const LIMIT = (() => {
  const i = process.argv.indexOf("--limit");
  const n = i >= 0 ? Number(process.argv[i + 1]) : Infinity;
  return Number.isFinite(n) && n > 0 ? n : Infinity;
})();
let worked = 0; // cut-outs this run has taken on (each means downloading + decoding a photo), for --limit
const CAL_DIR = path.resolve("data/calendars");
const HISTORY_DIR = path.resolve("data/cutout-history");

type Outcome = { status: "upgrade"; newUrl: string; how: string; bytes?: number } | { status: "skip"; reason: string } | { status: "deferred" } | { status: "fail"; reason: string };

const memo = new Map<string, Promise<Outcome>>();

async function upgradeOne(cutoutUrl: string, sourceUrl: string): Promise<Outcome> {
  // Every cut-out costs a photo download + decode just to verify it, so the budget counts all of them, not only newly built files.
  if (APPLY && worked >= LIMIT) return { status: "deferred" };
  if (APPLY) worked++;
  try {
    const cutoutBytes = await readSourceBytes(cutoutUrl);
    const working = await readSourceBytes(sourceUrl);

    const pairing = await verifyPairing(cutoutBytes, working);
    if (!pairing.ok) return { status: "skip", reason: `not verified as this card's photo (${pairing.reason}${Number.isFinite(pairing.diff) ? `, diff ${pairing.diff.toFixed(1)}` : ""})` };

    const history = await getCutoutHistory(sourceUrl);
    const entry = history.find((e) => e.url === cutoutUrl);
    const useRegions = entry?.kind === "manual" && !!entry.regions?.length;

    // A remove.bg result is named after its source (see autoCutoutFromUrl); give its refined version the
    // exact name the Auto Cut-out button would, so the two never produce duplicate history entries.
    const autoKey = createHash("sha1").update(`removebg:${sourceUrl}`).digest("hex");
    const isAutoResult = entry?.kind !== "manual" && path.basename(cutoutUrl) === `${autoKey}.png`;
    const name = isAutoResult ? `refined-${autoKey}.png` : `refined-${createHash("sha1").update(`${cutoutUrl}|${sourceUrl}`).digest("hex")}.png`;
    const newUrl = `/cache-images/${name}`;
    const how = useRegions ? "manual outline re-cut from full-size photo" : "shape stretched onto full-size photo";
    if (!APPLY) return { status: "upgrade", newUrl, how };

    await ensureBackup();
    const file = path.join(CACHE_DIR, name);
    let bytes: number;
    try {
      bytes = (await readFile(file)).length; // already built (e.g. same cut-out shared by duplicated calendars)
    } catch {
      const hi = await readHiResSourceBytes(sourceUrl);
      let png: Buffer;
      if (useRegions) {
        const base = await orientedSize(working);
        png = await compositeRegions(hi, entry!.regions!, base.width, base.height);
      } else {
        png = await refineFromMask(cutoutBytes, hi);
      }
      await mkdir(CACHE_DIR, { recursive: true });
      await writeFile(file, png);
      bytes = png.length;
    }
    return { status: "upgrade", newUrl, how, bytes };
  } catch (err) {
    return { status: "fail", reason: err instanceof Error ? err.message : String(err) };
  }
}

let backupPromise: Promise<string> | null = null;
/** Backs up calendars + cut-out history, once, right before the first change is made (so a no-op run leaves no backup behind). */
function ensureBackup(): Promise<string> {
  return (backupPromise ??= backup());
}

async function backup() {
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const dir = path.resolve("data/backups", `cutouts-${stamp}`);
  for (const [src, sub] of [[CAL_DIR, "calendars"], [HISTORY_DIR, "cutout-history"]] as const) {
    await mkdir(path.join(dir, sub), { recursive: true });
    let files: string[] = [];
    try {
      files = (await readdir(src)).filter((f) => f.endsWith(".json"));
    } catch {
      /* no such directory yet */
    }
    for (const f of files) await copyFile(path.join(src, f), path.join(dir, sub, f));
  }
  return dir;
}

async function main() {
  sharp.cache(false); // keep memory flat on small servers
  sharp.concurrency(1);
  console.log(APPLY ? "APPLY mode — calendars will be modified." : "DRY RUN — nothing will be changed (use --apply to do it).");

  const counts = { upgraded: 0, already: 0, skipped: 0, deferred: 0, failed: 0, calendarsChanged: 0 };
  const files = (await readdir(CAL_DIR)).filter((f) => f.endsWith(".json")).sort();
  for (const file of files) {
    const cal = JSON.parse(await readFile(path.join(CAL_DIR, file), "utf-8"));
    let changed = false;
    const historyUpdates: { sourceUrl: string; oldUrl: string; newUrl: string }[] = [];
    for (const title of cal.titles ?? []) {
      for (const el of title.specialElements ?? []) {
        if (el.kind !== "cutout") continue;
        const label = `${file.slice(0, 8)}  ${String(title.name).slice(0, 26).padEnd(26)}`;
        if (el.originalImageUrl || /\/refined-/.test(el.imageUrl)) {
          counts.already++;
          console.log(`  ${label} already full-resolution`);
          continue;
        }
        const src: string | undefined = title.image?.url;
        if (!src) {
          counts.skipped++;
          console.log(`  ${label} SKIP no card photo`);
          continue;
        }
        const key = `${el.imageUrl}|${src}`;
        if (!memo.has(key)) memo.set(key, upgradeOne(el.imageUrl, src));
        const result = await memo.get(key)!;
        (globalThis as { gc?: () => void }).gc?.(); // with `node --expose-gc`: hand buffers back between items on small servers
        if (result.status === "upgrade") {
          counts.upgraded++;
          console.log(`  ${label} ${APPLY ? "UPGRADED" : "would upgrade"}: ${result.how}${result.bytes ? ` (${(result.bytes / 1e6).toFixed(1)} MB)` : ""}`);
          if (APPLY) {
            historyUpdates.push({ sourceUrl: src, oldUrl: el.imageUrl, newUrl: result.newUrl });
            el.originalImageUrl = el.imageUrl;
            el.imageUrl = result.newUrl;
            changed = true;
          }
        } else if (result.status === "deferred") {
          counts.deferred++;
          console.log(`  ${label} deferred (run again to continue)`);
        } else if (result.status === "skip") {
          counts.skipped++;
          console.log(`  ${label} SKIP ${result.reason}`);
        } else {
          counts.failed++;
          console.log(`  ${label} FAILED ${result.reason}`);
        }
      }
    }
    if (changed) {
      counts.calendarsChanged++;
      await writeFile(path.join(CAL_DIR, file), JSON.stringify(cal, null, 2), "utf-8"); // updatedAt deliberately untouched
      for (const u of historyUpdates) await replaceCutoutHistoryUrl(u.sourceUrl, u.oldUrl, u.newUrl);
    }
  }
  if (backupPromise) console.log("\nBackup of the original calendars and cut-out history:", await backupPromise);
  console.log(`\n${APPLY ? "Done" : "Dry run complete"}: ${counts.upgraded} ${APPLY ? "upgraded" : "to upgrade"}, ${counts.already} already full-res, ${counts.skipped} skipped, ${counts.deferred} deferred, ${counts.failed} failed${APPLY ? `, ${counts.calendarsChanged} calendar file(s) rewritten` : ""}.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
