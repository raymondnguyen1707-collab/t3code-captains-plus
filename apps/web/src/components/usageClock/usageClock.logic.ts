import * as Schema from "effect/Schema";

export const BIN_MINUTES = 15;
export const BINS_PER_DAY = (24 * 60) / BIN_MINUTES;
export const BIN_SECONDS = BIN_MINUTES * 60;
export const TICK_MS = 10_000;
/** With no key, pointer or scroll for this long, the user has likely walked away. */
export const IDLE_MS = 5 * 60_000;
const KEPT_DAYS = 90;

/** Seconds of use by quarter hour of the local day ("0" to "95"), by local date. Empty bins are left out. */
export const UsageLog = Schema.Record(Schema.String, Schema.Record(Schema.String, Schema.Number));
export type UsageLog = typeof UsageLog.Type;
export type UsageDay = UsageLog[string];
export const EMPTY_LOG: UsageLog = {};

export function dayKey(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export const binOf = (date: Date) =>
  Math.floor((date.getHours() * 60 + date.getMinutes()) / BIN_MINUTES);

/** Calendar days, not 24-hour steps, so a clock change cannot skip or repeat one. */
export const addDays = (date: Date, days: number) =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate() + days, 12);

/**
 * The seconds one tick adds. A tick that comes late, after sleep or a frozen page, covers time the
 * user may not have been here, so it counts as an ordinary one.
 */
export function tickSeconds(input: {
  readonly elapsedMs: number;
  readonly sinceInteractionMs: number;
  readonly focused: boolean;
}): number {
  if (!input.focused || input.sinceInteractionMs >= IDLE_MS || input.elapsedMs <= 0) return 0;
  return Math.round(Math.min(input.elapsedMs, TICK_MS * 1.5) / 1000);
}

export function addUse(log: UsageLog, now: Date, seconds: number): UsageLog {
  if (seconds <= 0) return log;
  const key = dayKey(now);
  const bin = String(binOf(now));
  const day = log[key] ?? {};
  const next = {
    ...log,
    [key]: { ...day, [bin]: Math.min(BIN_SECONDS, (day[bin] ?? 0) + seconds) },
  };
  if (log[key]) return next;
  const oldest = dayKey(addDays(now, 1 - KEPT_DAYS));
  return Object.fromEntries(Object.entries(next).filter(([date]) => date >= oldest));
}

/** The day's total, or only its bins up to and including `throughBin`. */
export function totalSeconds(day: UsageDay | undefined, throughBin = BINS_PER_DAY): number {
  let total = 0;
  for (const [bin, seconds] of Object.entries(day ?? {}))
    if (Number(bin) <= throughBin) total += seconds;
  return total;
}

export function hourlySeconds(day: UsageDay | undefined): ReadonlyArray<number> {
  const hours = Array.from({ length: 24 }, () => 0);
  for (const [bin, seconds] of Object.entries(day ?? {})) {
    const hour = Math.floor((Number(bin) * BIN_MINUTES) / 60);
    hours[hour] = (hours[hour] ?? 0) + seconds;
  }
  return hours;
}

export function formatUse(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} phút`;
  return minutes % 60 === 0
    ? `${minutes / 60} giờ`
    : `${Math.floor(minutes / 60)} giờ ${minutes % 60} phút`;
}

export function binLabel(bin: number): string {
  const at = (index: number) => {
    const minutes = index * BIN_MINUTES;
    return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
  };
  return `${at(bin)}–${at(bin + 1)}`;
}

/** The bin under a point given from the center of the dial, with 00:00 at the top. */
export function binAtPoint(x: number, y: number): number {
  const turn = (Math.atan2(x, -y) / (2 * Math.PI) + 1) % 1;
  return Math.min(BINS_PER_DAY - 1, Math.floor(turn * BINS_PER_DAY));
}
