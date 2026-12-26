import { EnvironmentId, ThreadId } from "@t3tools/contracts";
import { describe, expect, it } from "vite-plus/test";

import {
  arrange,
  centerDivider,
  dividersOf,
  dropAt,
  idsOf,
  type Layout,
  moveDivider,
  placeAnywhere,
  placeAtEdge,
  placeBeside,
  readLayout,
  rectsOf,
  removePanel,
  swapPanels,
} from "./layout.logic";
import {
  addPanel,
  APP_IDS,
  APPS,
  arrangePanels,
  closePanel,
  focusedOf,
  focusPanel,
  minimizePanel,
  movePanel,
  NO_WORKSPACE,
  panelOf,
  readWorkspace,
  restorePanel,
  urlToKeep,
  type View,
  webUrlOf,
  type Workspace,
  isPrivateView,
} from "./workspace.logic";

const EMPTY: View = { kind: "empty" };
const anywhere = { kind: "anywhere", aspect: 1.6 } as const;
const withPanels = (count: number): Workspace =>
  Array.from({ length: count }, (_, index) => `p${index + 1}`).reduce(
    (workspace, id) => addPanel(workspace, id, EMPTY, anywhere),
    NO_WORKSPACE,
  );
/** Every panel takes room, none overlap, and together they fill the workspace. */
function expectTiled(layout: Layout | null) {
  const rects = [...rectsOf(layout).values()];
  expect(rects.reduce((sum, { width, height }) => sum + width * height, 0)).toBeCloseTo(1);
  for (const [index, a] of rects.entries())
    for (const b of rects.slice(index + 1)) {
      const across = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
      const down = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
      expect(across > 1e-9 && down > 1e-9).toBe(false);
    }
}

describe("layout", () => {
  it("tiles every template for one to six panels", () => {
    for (let count = 1; count <= 6; count += 1) {
      const ids = Array.from({ length: count }, (_, index) => `${index}`);
      for (const template of ["grid", "columns", "main"] as const) {
        const layout = arrange(ids, template);
        expect(idsOf(layout).toSorted()).toEqual(ids);
        expectTiled(layout);
      }
    }
  });

  it("keeps a row flat, so that dividers move only their neighbours", () => {
    const layout = placeBeside(placeBeside("a", "b", "a", "right"), "c", "b", "right");
    expect(layout).toEqual({ axis: "x", sizes: [0.5, 0.25, 0.25], children: ["a", "b", "c"] });
    const moved = moveDivider(layout, dividersOf(layout)[1]!, 0.1, 0.05);
    expect(rectsOf(moved).get("a")!.width).toBeCloseTo(0.5);
    expect(rectsOf(moved).get("b")!.width).toBeCloseTo(0.35);
    expect(rectsOf(centerDivider(moved, dividersOf(moved)[1]!)).get("b")!.width).toBeCloseTo(0.25);
  });

  it("stops a divider at the smallest size", () => {
    const layout = placeBeside("a", "b", "a", "bottom");
    const divider = dividersOf(layout)[0]!;
    expect(rectsOf(moveDivider(layout, divider, 5, 0.2)).get("b")!.height).toBeCloseTo(0.2);
    expect(rectsOf(moveDivider(layout, divider, -5, 0.2)).get("a")!.height).toBeCloseTo(0.2);
  });

  it("gives a closed panel's room to its neighbours", () => {
    const layout = arrange(["a", "b", "c", "d"], "grid");
    const rest = removePanel(layout, "a");
    expectTiled(rest);
    expect(rectsOf(rest).get("b")!.width).toBeCloseTo(1);
    expect(removePanel("a", "a")).toBeNull();
  });

  it("swaps and places along an edge", () => {
    const layout = arrange(["a", "b", "c", "d"], "grid")!;
    expect(idsOf(swapPanels(layout, "a", "d"))).toEqual(["d", "b", "c", "a"]);
    const edged = placeAtEdge(layout, "e", "left");
    expect(rectsOf(edged).get("e")).toMatchObject({ x: 0, y: 0, height: 1, width: 0.5 });
    expectTiled(edged);
  });

  it("splits the largest panel across its longer side", () => {
    expect(placeAnywhere("a", "b", 2)).toMatchObject({ axis: "x" });
    expect(placeAnywhere("a", "b", 0.5)).toMatchObject({ axis: "y" });
  });

  it("aims at sides, the middle and the outer edge", () => {
    const layout = placeBeside("a", "b", "a", "right");
    const room = { width: 1000, height: 600 };
    expect(dropAt(layout, { x: 250, y: 300 }, room)).toEqual({ kind: "onto", id: "a" });
    expect(dropAt(layout, { x: 520, y: 300 }, room)).toEqual({
      kind: "beside",
      id: "b",
      side: "left",
    });
    expect(dropAt(layout, { x: 750, y: 570 }, room)).toEqual({
      kind: "beside",
      id: "b",
      side: "bottom",
    });
    expect(dropAt(layout, { x: 5, y: 300 }, room)).toEqual({ kind: "edge", side: "left" });
    expect(dropAt(layout, { x: -5, y: 300 }, room)).toBeNull();
  });
});

describe("workspace", () => {
  it("never shows more than six panels and loses none", () => {
    const full = withPanels(6);
    expect(full.minimized).toEqual([]);
    const over = addPanel(focusPanel(full, "p1"), "p7", EMPTY, anywhere);
    expect(idsOf(over.layout)).toHaveLength(6);
    // p1 was used just before, so the one left alone the longest goes.
    expect(over.minimized).toEqual(["p2"]);
    expect(focusedOf(over)).toBe("p7");
    const back = restorePanel(over, "p2", 1.6);
    expect(idsOf(back.layout)).toContain("p2");
    expect(back.minimized).toHaveLength(1);
    expectTiled(back.layout);
  });

  it("puts a dropped thread in the aimed place when full", () => {
    const over = addPanel(withPanels(6), "new", EMPTY, { kind: "onto", id: "p5" });
    expect(over.minimized).toEqual(["p5"]);
  });

  it("minimizes, restores and closes", () => {
    const away = minimizePanel({ ...withPanels(3), maximized: "p2" }, "p2");
    expect(away).toMatchObject({ minimized: ["p2"], maximized: null });
    expectTiled(away.layout);
    expect(closePanel(away, "p2").views).not.toHaveProperty("p2");
    expect(closePanel(withPanels(1), "p1")).toEqual(NO_WORKSPACE);
  });

  it("moves panels without losing any", () => {
    const workspace = arrangePanels(withPanels(4), "grid");
    for (const drop of [
      { kind: "edge", side: "top" },
      { kind: "beside", id: "p3", side: "left" },
      { kind: "onto", id: "p4" },
      { kind: "onto", id: "p1" },
    ] as const) {
      const moved = movePanel(workspace, "p1", drop);
      expect(idsOf(moved.layout).toSorted()).toEqual(["p1", "p2", "p3", "p4"]);
      expectTiled(moved.layout);
    }
  });

  it("finds the panel that already shows a thread or an app", () => {
    const thread: View = {
      kind: "thread",
      environmentId: EnvironmentId.make("env"),
      threadId: ThreadId.make("t1"),
    };
    const workspace = addPanel(withPanels(1), "chat", thread, anywhere);
    expect(panelOf(workspace, { ...thread })).toBe("chat");
    expect(panelOf(workspace, { ...thread, threadId: ThreadId.make("t2") })).toBeNull();
  });

  it("comes back from storage as it was", () => {
    let workspace = addPanel(
      withPanels(2),
      "app",
      { kind: "app", app: "chatgpt", url: `${APPS.chatgpt.url}create` },
      anywhere,
    );
    workspace = minimizePanel(workspace, "p1");
    expect(readWorkspace(JSON.parse(JSON.stringify(workspace)))).toEqual(workspace);
  });

  it("keeps an app on its own site, its other address included", () => {
    const urlOf = (app: string, url: string) =>
      readWorkspace({ views: { a: { kind: "app", app, url } }, layout: "a" }).views["a"];
    const notebook = "https://notebook.google.com/notebook/1";
    expect(urlOf("notebooklm", notebook)).toMatchObject({ url: notebook });
    expect(urlOf("notebooklm", "https://accounts.google.com/")).toMatchObject({
      url: APPS.notebooklm.url,
    });
    // Only apps that open beside a thread have a key there.
    const beside = APP_IDS.filter((app) => !APPS[app].isPrivate);
    expect(new Set(beside.map((app) => APPS[app].shortcut)).size).toBe(beside.length);
  });

  it("survives damaged storage", () => {
    for (const value of [null, 3, "x", {}, { views: 1, layout: [] }, { layout: { axis: "x" } }])
      expect(readWorkspace(value)).toEqual(NO_WORKSPACE);
    const saved = readWorkspace({
      views: {
        a: { kind: "app", app: "chatgpt", url: "https://evil.example/x" },
        b: { kind: "?" },
      },
      layout: { axis: "x", sizes: [0.5, 0.5], children: ["a", "b"] },
      maximized: "b",
    });
    expect(saved).toMatchObject({ layout: "a", maximized: null });
    expect(saved.views["a"]).toMatchObject({ url: APPS.chatgpt.url });
    expect(readLayout({ axis: "x", sizes: [Number.NaN, 1], children: ["a", "b"] })).toBe("b");
  });
});

describe("addresses", () => {
  it("never keeps a sign-in page or a one-time code", () => {
    expect(urlToKeep("https://ads.example.com/ads?account=1#x")).toBe(
      "https://ads.example.com/ads?account=1",
    );
    for (const url of [
      "https://ads.example.com/auth/login",
      "https://studio.example.com/oauth/callback?x=1",
      "https://studio.example.com/create?access_token=abc",
      "https://studio.example.com/?code=abc",
      "about:blank",
    ])
      expect(urlToKeep(url)).toBeNull();
    expect(urlToKeep("https://example.com/authors")).toBe("https://example.com/authors");
  });

  it("tells an address from a search", () => {
    expect(webUrlOf("linear.app/example")).toBe("https://linear.app/example");
    expect(webUrlOf("localhost:3000")).toBe("http://localhost:3000/");
    for (const words of ["", "studio", "bug fixer", "v1.2", "javascript:alert(1)"])
      expect(webUrlOf(words)).toBeNull();
  });
});

describe("private pages", () => {
  it("keeps social sites and added links apart from the profile agents use", () => {
    expect(isPrivateView({ kind: "app", app: "facebook", url: APPS.facebook.url })).toBe(true);
    expect(isPrivateView({ kind: "app", app: "x", url: APPS.x.url })).toBe(false);
    const link = {
      kind: "web",
      url: "https://example.com/",
      isPrivate: true,
      site: "one",
    } as const;
    expect(isPrivateView(link)).toBe(true);
    // Saved and read back, it is still private and still the same site.
    const saved = readWorkspace({ views: { a: link } });
    expect(saved.views["a"]).toEqual(link);
  });
});
