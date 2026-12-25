import { describe, expect, it } from "vite-plus/test";

import { hoursOf, hourUnder, isWorse, placesOf } from "./rhythm.logic";

describe("rhythm", () => {
  it("reads the hour under the finger, midnight on top and noon below", () => {
    expect(hourUnder(1, -100)).toBe(0);
    expect(hourUnder(100, 1)).toBe(6);
    expect(hourUnder(-1, 100)).toBe(12);
    expect(hourUnder(-100, -1)).toBe(18);
    expect(hourUnder(-1, -100)).toBe(23);
  });
  it("splits an hour into all use and distractions", () => {
    const app = (id: string, hours: Record<string, number>) => ({
      id,
      name: id,
      seconds: 0,
      hours,
    });
    const hours = hoursOf(
      {
        day: "2026-12-24",
        updatedAt: "",
        totalSeconds: 0,
        hours: { "9": 1800 },
        apps: [app("a", { "9": 600 }), app("b", { "9": 1200 })],
      },
      [{ day: "2026-12-24", app: "a", kind: "distraction", note: "" }],
    );
    expect(hours).toHaveLength(24);
    expect(hours[9]).toEqual({ at: 9, minutes: 30, distracted: 10 });
    expect(hoursOf(undefined, [])[9]).toEqual({ at: 9, minutes: 0, distracted: 0 });
  });
  it("keeps both marks on the line", () => {
    const late = { kind: "late", minutesNow: 1470, minutesUsual: 1395 } as const;
    expect(placesOf(late).now).toBeGreaterThan(placesOf(late).usual);
    expect(isWorse(late)).toBe(true);
    const less = { kind: "app", app: null, secondsNow: 0, secondsUsual: 600 } as const;
    expect(placesOf(less).now).toBe(0);
    expect(placesOf(less).usual).toBeCloseTo(0.86);
    expect(isWorse(less)).toBe(false);
  });
});
