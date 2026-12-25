import { describe, expect, it } from "vite-plus/test";
import {
  effectiveHiddenNavigationTabs,
  enabledNavigationTabs,
  isPageTab,
  overflowNavigationTabs,
  selectedNavigationTab,
  visibleNavigationTabs,
} from "./navigation-tab-order";

const MAIN = ["today", "agents", "brain", "rhythm"];

describe("navigation tab order", () => {
  it("keeps the other shared entry available when its remembered holder is hidden", () => {
    const shown = (hidden: string[], selected: "threads" | "issues", last: string) =>
      enabledNavigationTabs(undefined, effectiveHiddenNavigationTabs(hidden, selected, last));
    expect(shown(["usage", "pullRequests"], "threads", "pullRequests")).toEqual([
      ...MAIN,
      "threads",
      "issues",
    ]);
    expect(shown(["issues"], "issues", "issues")).toEqual([
      ...MAIN,
      "threads",
      "pullRequests",
      "usage",
    ]);
    expect(shown(["issues", "pullRequests"], "threads", "issues")).toEqual([
      ...MAIN,
      "threads",
      "usage",
    ]);
    expect(shown([], "threads", "issues")).toEqual([...MAIN, "threads", "issues", "usage"]);
  });
  it("gives the bar to the four main screens and the rest to the last slot", () => {
    expect(visibleNavigationTabs()).toEqual(MAIN);
    expect(overflowNavigationTabs()[0]).toBe("threads");
    expect(selectedNavigationTab(undefined, "threads", false)).toBe("settings");
    expect(MAIN.every(isPageTab)).toBe(true);
    expect(isPageTab("threads")).toBe(false);
  });
});
