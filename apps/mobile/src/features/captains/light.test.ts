import { describe, expect, it } from "vite-plus/test";

import { isNightAt, mix, paletteAt, skyAt, sunPath } from "./light";

describe("light", () => {
  it("turns the sky and the palette dark at the same minute", () => {
    for (const [hour, isNight] of [
      [5.98, true],
      [6, false],
      [18.68, false],
      [18.7, true],
    ] as const) {
      expect(isNightAt(hour)).toBe(isNight);
      expect(paletteAt(hour).isNight).toBe(isNight);
      const horizon = Number.parseInt(skyAt(hour)[1].slice(1, 3), 16);
      expect(horizon < 80).toBe(isNight);
    }
  });
  it("has a sky for every minute of the day", () => {
    for (let minute = 0; minute <= 24 * 60; minute += 1)
      for (const color of skyAt(minute / 60)) expect(color).toMatch(/^#[0-9a-f]{6}$/);
  });
  it("mixes colors and keeps the ends", () => {
    expect(mix("#000000", "#ffffff", 0)).toBe("#000000");
    expect(mix("#000000", "#ffffff", 1)).toBe("#ffffff");
  });
  it("keeps the sun on the screen before dawn and after dusk", () => {
    const { at } = sunPath(393, 184);
    expect(at(2)).toEqual(at(6));
    expect(at(23.5)).toEqual(at(22));
    expect(at(12.25).y).toBeLessThan(at(8).y);
    expect(at(22).x).toBe(393 - 28);
  });
});
