import { describe, expect, it } from "vite-plus/test";

import {
  addDays,
  addUse,
  binAtPoint,
  binLabel,
  binOf,
  dayKey,
  EMPTY_LOG,
  formatUse,
  hourlySeconds,
  tickSeconds,
  totalSeconds,
} from "./usageClock.logic";

const at = (day: number, hour: number, minute = 0) => new Date(2026, 11, day, hour, minute);
const tick = { elapsedMs: 10_000, sinceInteractionMs: 0, focused: true };

describe("usage clock", () => {
  it("counts only a focused window the user touched in the last five minutes", () => {
    expect(tickSeconds(tick)).toBe(10);
    expect(tickSeconds({ ...tick, focused: false })).toBe(0);
    expect(tickSeconds({ ...tick, sinceInteractionMs: 299_000 })).toBe(10);
    expect(tickSeconds({ ...tick, sinceInteractionMs: 300_000 })).toBe(0);
  });

  it("does not count the hours a sleeping computer skipped", () => {
    expect(tickSeconds({ ...tick, elapsedMs: 8 * 3_600_000 })).toBe(15);
    expect(tickSeconds({ ...tick, elapsedMs: -5_000 })).toBe(0);
  });

  it("splits days at local midnight and fills a quarter hour at most", () => {
    let log = addUse(EMPTY_LOG, at(24, 23, 59), 10);
    log = addUse(log, at(25, 0, 0), 10);
    expect(log).toEqual({ "2026-12-24": { "95": 10 }, "2026-12-25": { "0": 10 } });
    log = addUse(log, at(25, 0, 14), 5_000);
    expect(log["2026-12-25"]).toEqual({ "0": 900 });
  });

  it("drops days older than ninety days", () => {
    const old = addUse(EMPTY_LOG, addDays(at(24, 9), -90), 10);
    const kept = addUse(old, addDays(at(24, 9), -89), 10);
    expect(Object.keys(addUse(kept, at(24, 9), 10))).toEqual([
      dayKey(addDays(at(24, 9), -89)),
      "2026-12-24",
    ]);
  });

  it("totals a day, part of a day and each hour", () => {
    const day = { "36": 600, "37": 300, "60": 120 };
    expect(totalSeconds(day)).toBe(1020);
    expect(totalSeconds(day, 37)).toBe(900);
    expect(totalSeconds(undefined)).toBe(0);
    expect(hourlySeconds(day)[9]).toBe(900);
    expect(hourlySeconds(day)[15]).toBe(120);
  });

  it("labels times and finds the bin under the pointer", () => {
    expect([59, 3600, 13_320].map(formatUse)).toEqual(["0 phút", "1 giờ", "3 giờ 42 phút"]);
    expect(binLabel(95)).toBe("23:45–24:00");
    expect(binOf(at(24, 14, 31))).toBe(58);
    expect(binAtPoint(0.01, -1)).toBe(0);
    expect(binAtPoint(1, 0.01)).toBe(24);
    expect(binAtPoint(0, 1)).toBe(48);
    expect(binAtPoint(-0.01, -1)).toBe(95);
  });
});
