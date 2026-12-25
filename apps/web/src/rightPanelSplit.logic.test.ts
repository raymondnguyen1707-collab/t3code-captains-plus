import { describe, expect, it } from "vite-plus/test";

import { idsOf } from "./components/workspace/layout.logic";
import {
  dropTab,
  followTabs,
  hideTab,
  type PanelSplit,
  readSplit,
  splitOf,
} from "./rightPanelSplit.logic";

type Tabs = {
  surfaces: ReadonlyArray<{ id: string }>;
  activeSurfaceId: string | null;
  split?: PanelSplit;
};
const tabs = (ids: string, active: string | null, split?: PanelSplit): Tabs => ({
  surfaces: ids.split(" ").map((id) => ({ id })),
  activeSurfaceId: active,
  ...(split ? { split } : {}),
});
/** The tabs on screen, in the order of the layout. */
const shown = (split: PanelSplit | null | undefined) =>
  split ? idsOf(split.layout).map((slot) => split.slots[slot]) : null;
const drop = (state: Tabs, id: string, side: "right" | "bottom", slot = "a"): Tabs => {
  const split = dropTab(state, id, { kind: "beside", id: slot, side });
  if (!split) throw new Error("nothing dropped");
  return { ...state, split, activeSurfaceId: id };
};
const two = drop(tabs("one two three four", "one"), "two", "bottom");
const three = drop(two, "three", "right", "b");

describe("dividing the right panel", () => {
  it("shows the active tab over the whole panel until it is divided", () => {
    expect(shown(splitOf(tabs("one two", "two")))).toEqual(["two"]);
    expect(splitOf(tabs("one", null))).toBeNull();
  });

  it("puts a dropped tab beside the one on screen", () => {
    expect(two.split?.layout).toEqual({ axis: "y", sizes: [0.5, 0.5], children: ["a", "b"] });
    expect(shown(two.split)).toEqual(["one", "two"]);
    expect(shown(three.split)).toEqual(["one", "two", "three"]);
  });

  it("moves the only tab on screen beside its neighbour, and does nothing without one", () => {
    expect(shown(drop(tabs("one two", "one"), "one", "bottom").split)).toEqual(["two", "one"]);
    expect(dropTab(tabs("one", "one"), "one", { kind: "edge", side: "left" })).toBeNull();
  });

  it("replaces the tab it lands on when three are shown", () => {
    const full = dropTab(three, "four", { kind: "beside", id: "b", side: "left" });
    expect(shown(full)).toEqual(["one", "four", "three"]);
    expect(dropTab(three, "four", { kind: "edge", side: "left" })).toBeNull();
  });

  it("swaps and moves tabs already on screen without changing their slots", () => {
    const swapped = dropTab(two, "two", { kind: "onto", id: "a" });
    expect(shown(swapped)).toEqual(["two", "one"]);
    expect(swapped?.slots).toEqual(two.split?.slots);
    expect(shown(dropTab(three, "one", { kind: "edge", side: "right" }))).toEqual([
      "two",
      "three",
      "one",
    ]);
  });

  it("hides a tab but never the last one", () => {
    const hidden = hideTab(two, "one");
    expect(shown(hidden)).toEqual(["two"]);
    expect(hideTab({ ...two, split: hidden! }, "two")).toBeNull();
  });
});

describe("following the tabs", () => {
  const follow = (before: Tabs, change: Partial<Tabs>) =>
    followTabs(before, { ...before, ...change });

  it("moves the focus to a tab on screen, and shows any other in the focused slot", () => {
    expect(shown(follow(two, { activeSurfaceId: "one" }).split)).toEqual(["one", "two"]);
    expect(shown(follow(two, { activeSurfaceId: "four" }).split)).toEqual(["one", "four"]);
  });

  it("gives the room of a closed tab to the others, and focuses one of them", () => {
    const after = follow(two, tabs("one three four", "three"));
    expect(shown(after.split)).toEqual(["one"]);
    expect(after.activeSurfaceId).toBe("one");
    expect(shown(follow(two, tabs("two three four", "two")).split)).toEqual(["two"]);
  });

  it("shows the next tab when the last one on screen closes", () => {
    const alone: Tabs = { ...two, split: hideTab(two, "one")! };
    const after = follow(alone, tabs("one three", "three"));
    expect(shown(after.split)).toEqual(["three"]);
    expect(after.activeSurfaceId).toBe("three");
  });

  it("keeps the slot of a page that gets its real id, focused or not", () => {
    const loading = drop(tabs("one browser:new", "one"), "browser:new", "bottom");
    expect(shown(follow(loading, tabs("one browser:7", "browser:7")).split)).toEqual([
      "one",
      "browser:7",
    ]);
    const elsewhere = follow(loading, { activeSurfaceId: "one" });
    expect(shown(follow(elsewhere, tabs("one browser:7", "one")).split)).toEqual([
      "one",
      "browser:7",
    ]);
  });

  it("forgets the split once every tab is closed", () => {
    expect(followTabs(two, { surfaces: [], activeSurfaceId: null, split: two.split! })).toEqual({
      surfaces: [],
      activeSurfaceId: null,
    });
  });
});

describe("reading a saved split", () => {
  it("restores one that it wrote", () => {
    expect(readSplit(JSON.parse(JSON.stringify(three.split)), three)).toEqual(three.split);
  });

  it("drops closed tabs and refuses anything else", () => {
    expect(shown(readSplit(three.split, tabs("one three", "three")))).toEqual(["one", "three"]);
    expect(readSplit({ layout: "z", slots: { z: "one" } }, tabs("one", "one"))).toBeNull();
    expect(readSplit(two.split, tabs("one two four", "four"))).toBeNull();
    expect(readSplit("a", two)).toBeNull();
  });
});
