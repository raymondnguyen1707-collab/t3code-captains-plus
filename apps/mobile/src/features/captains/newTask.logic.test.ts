import { describe, expect, it } from "vite-plus/test";

import { isNightAt } from "./light";
import { builtRows, hourInTheme } from "./newTask.logic";

const rows = Array.from({ length: 14 }, () => "aa");
const built = (length: number) => builtRows(rows, length).filter((row) => row === "aa").length;

describe("new task bot", () => {
  it("starts with its feet, grows with the words and keeps its height", () => {
    expect(built(0)).toBe(4);
    expect(builtRows(rows, 0)[0]).toBe("..");
    expect(builtRows(rows, 0).at(-1)).toBe("aa");
    expect(built(30)).toBeGreaterThan(built(10));
    expect(built(60)).toBe(14);
    expect(built(900)).toBe(14);
    expect(builtRows(rows, 0)).toHaveLength(14);
  });
  it("takes an hour with the same colors as the page", () => {
    expect(hourInTheme(9.5, false)).toBe(9.5);
    expect(hourInTheme(23, true)).toBe(23);
    expect(isNightAt(hourInTheme(9.5, true))).toBe(true);
    expect(isNightAt(hourInTheme(23, false))).toBe(false);
  });
});
