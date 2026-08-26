import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const USAGE_FILE = path.resolve("data/removebg-usage.json");

// remove.bg's free tier grants 50 credits/month, resetting on the 20th of each month (per the
// user's account). "The period covering today" started on the most recent 20th and ends the day
// before next month's 20th.
export const REMOVEBG_MONTHLY_LIMIT = 50;
const RESET_DAY = 20;

interface UsageState {
  period: string; // "YYYY-MM" of the period's start month
  count: number;
}

export interface RemoveBgUsage {
  used: number;
  limit: number;
  resetsAt: string;
}

function periodStart(now = new Date()): Date {
  const monthOffset = now.getDate() >= RESET_DAY ? 0 : -1;
  return new Date(now.getFullYear(), now.getMonth() + monthOffset, RESET_DAY);
}

function periodKey(now = new Date()): string {
  const d = periodStart(now);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function resetsAtIso(): string {
  const start = periodStart();
  return new Date(start.getFullYear(), start.getMonth() + 1, RESET_DAY).toISOString();
}

async function readState(): Promise<UsageState> {
  try {
    const raw = await readFile(USAGE_FILE, "utf-8");
    const parsed = JSON.parse(raw) as Partial<UsageState> & { month?: string; count?: number };
    if (parsed.period === periodKey()) return parsed as UsageState;
    if (!parsed.period && typeof parsed.month === "string" && typeof parsed.count === "number") {
      // Legacy calendar-month format, from before the reset day was corrected to the 20th — carry
      // the real recorded count forward instead of silently losing it.
      return { period: periodKey(), count: parsed.count };
    }
  } catch {
    // no file yet, or malformed/stale period — start fresh below
  }
  return { period: periodKey(), count: 0 };
}

async function writeState(state: UsageState): Promise<void> {
  await mkdir(path.dirname(USAGE_FILE), { recursive: true });
  await writeFile(USAGE_FILE, JSON.stringify(state));
}

export async function getRemoveBgUsage(): Promise<RemoveBgUsage> {
  const state = await readState();
  return { used: state.count, limit: REMOVEBG_MONTHLY_LIMIT, resetsAt: resetsAtIso() };
}

/** Records one real remove.bg API call — never call this on a cache hit. */
export async function incrementRemoveBgUsage(): Promise<RemoveBgUsage> {
  const state = await readState();
  state.count += 1;
  await writeState(state);
  return { used: state.count, limit: REMOVEBG_MONTHLY_LIMIT, resetsAt: resetsAtIso() };
}
