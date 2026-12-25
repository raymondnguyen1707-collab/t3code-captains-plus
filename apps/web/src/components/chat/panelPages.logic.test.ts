import { describe, expect, it } from "vite-plus/test";

import type { ThreadRightPanelState } from "../../rightPanelStore";
import { pageUrl, readSavedPanel, savedPanelOf } from "./panelPages.logic";

const panel: ThreadRightPanelState = {
  isOpen: true,
  activeSurfaceId: "news",
  surfaces: [
    { id: "news", kind: "news" },
    { id: "browser:tab", kind: "preview", resourceId: "tab" },
  ],
  split: {
    layout: { axis: "y", sizes: [0.4, 0.6], children: ["b", "a"] },
    slots: { a: "news", b: "browser:tab" },
  },
};
const pageOf = () => ({ url: "https://studio.example.com/projects/7", profileId: "work" });

describe("the web pages of a divided panel", () => {
  it("keeps where each page was, and reads back what it wrote", () => {
    const saved = savedPanelOf("run-1", panel, pageOf);
    expect(saved).toEqual({
      epoch: "run-1",
      split: panel.split,
      activeSlot: "a",
      pages: { b: { url: "https://studio.example.com/projects/7", profileId: "work" } },
    });
    expect(readSavedPanel(JSON.parse(JSON.stringify(saved)))).toEqual(saved);
  });

  it("keeps nothing for a closed or undivided panel, or one without web pages", () => {
    expect(savedPanelOf("run-1", { ...panel, isOpen: false }, pageOf)).toBeNull();
    const { split: _split, ...whole } = panel;
    expect(savedPanelOf("run-1", whole, pageOf)).toBeNull();
    expect(savedPanelOf("run-1", panel, () => null)).toBeNull();
  });

  it("never keeps a sign-in address, a fragment or anything but a web page", () => {
    expect(pageUrl("https://ads.example.com/auth/login?code=123456")).toBe(
      "https://ads.example.com/",
    );
    expect(pageUrl("https://studio.example.com/a#token=1")).toBe("https://studio.example.com/a");
    expect(pageUrl("file:///etc/hosts")).toBeNull();
  });

  it("refuses storage that holds something else", () => {
    expect(readSavedPanel(null)).toBeNull();
    expect(readSavedPanel({ epoch: 1, split: panel.split, activeSlot: "a", pages: {} })).toBeNull();
  });
});
