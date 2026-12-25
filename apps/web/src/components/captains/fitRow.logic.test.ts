import { describe, expect, it } from "vite-plus/test";

import { fitRow, MAX_BUTTONS } from "./fitRow.logic";

describe("a row of the sidebar", () => {
  const seven = ["a", "b", "c", "d", "e", "f", "g"];

  it("has at most five buttons, the one for the rest included", () => {
    const { row, more } = fitRow(seven, ["a", "g", "b", "c", "d", "e", "f"]);
    expect(row).toEqual(["a", "b", "c", "g"]);
    expect(more).toEqual(["d", "e", "f"]);
    expect(row.length + 1).toBe(MAX_BUTTONS);
  });

  it("shows everything when it fits, and fills the places of hidden ones", () => {
    expect(fitRow(seven.slice(0, 5))).toEqual({ row: seven.slice(0, 5), more: [] });
    expect(fitRow(["b", "c", "d", "e", "f", "g"], seven).row).toEqual(["b", "c", "d", "e"]);
  });
});
