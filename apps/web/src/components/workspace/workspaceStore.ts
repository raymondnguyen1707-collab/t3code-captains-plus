import type { DesktopPreviewTabState } from "@t3tools/contracts";
import { create } from "zustand";

import { windowKey } from "~/appWindow";
import { randomUUID } from "~/lib/utils";
import { type Drop, type Layout, type Template } from "./layout.logic";
import type { MessageAppId } from "./messages.logic";
import { forget } from "./messagesStore";
import {
  addPanel,
  APPS,
  type AppId,
  arrangePanels,
  closePanel,
  focusedOf,
  focusPanel,
  minimizePanel,
  movePanel,
  panelOf,
  type Place,
  readWorkspace,
  restorePanel,
  setView,
  urlToKeep,
  type View,
  type Workspace,
} from "./workspace.logic";

const STORAGE_KEY = windowKey("t3code:workspace:v1");
/** Set while the workspace is on screen, so that T3 opens on it again. */
const OPEN_KEY = windowKey("t3code:workspace:open:v1");
const SAVE_DELAY_MS = 250;

function load(): Workspace {
  try {
    return readWorkspace(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null"));
  } catch {
    return readWorkspace(null);
  }
}

export const useWorkspace = create<Workspace>(load);

let saveTimer: number | null = null;
function save() {
  if (saveTimer !== null) window.clearTimeout(saveTimer);
  saveTimer = null;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(useWorkspace.getState()));
  } catch (error) {
    console.error("Could not save the workspace.", error);
  }
}
useWorkspace.subscribe(() => {
  saveTimer ??= window.setTimeout(save, SAVE_DELAY_MS);
});
window.addEventListener("pagehide", () => {
  if (saveTimer !== null) save();
});

let openAtStart = localStorage.getItem(OPEN_KEY) !== null;
/** Whether T3 was closed on the workspace. True once, for the first page of a session. */
export function takeOpenAtStart(): boolean {
  const wasOpen = openAtStart;
  openAtStart = false;
  return wasOpen;
}
export const setWorkspaceOpen = (isOpen: boolean) =>
  isOpen ? localStorage.setItem(OPEN_KEY, "1") : localStorage.removeItem(OPEN_KEY);

const change = (next: (workspace: Workspace) => Workspace) => useWorkspace.setState(next);

/** Width by height of the workspace on screen. The page keeps it current. */
let aspect = 16 / 10;
export const setWorkspaceAspect = (value: number) => {
  if (Number.isFinite(value) && value > 0) aspect = value;
};

export const focus = (id: string) => change((workspace) => focusPanel(workspace, id));
export const minimize = (id: string) => change((workspace) => minimizePanel(workspace, id));
export const restore = (id: string) => change((workspace) => restorePanel(workspace, id, aspect));
export const move = (id: string, drop: Drop) =>
  change((workspace) => movePanel(workspace, id, drop));
export const show = (id: string, view: View) => change((workspace) => setView(workspace, id, view));
export const arrangeAll = (template: Template) =>
  change((workspace) => arrangePanels(workspace, template));
export const setLayout = (layout: Layout) => change((workspace) => ({ ...workspace, layout }));
export const toggleMaximized = (id: string) =>
  change((workspace) =>
    focusPanel({ ...workspace, maximized: workspace.maximized === id ? null : id }, id),
  );

export function add(view: View, place: Place = { kind: "anywhere", aspect }): string {
  const id = randomUUID();
  change((workspace) => addPanel(workspace, id, view, place));
  return id;
}

/**
 * Brings something on screen: the panel that already shows it, else an empty panel, else a new
 * one. A place given by a drag always wins over an empty panel elsewhere.
 */
export function open(view: View, place?: Place): string {
  const workspace = useWorkspace.getState();
  const existing = panelOf(workspace, view);
  if (existing !== null) {
    restore(existing);
    if (place && place.kind !== "anywhere") move(existing, place);
    return existing;
  }
  const target = place?.kind === "onto" ? place.id : place ? null : focusedOf(workspace);
  if (target !== null && workspace.views[target]?.kind === "empty") {
    show(target, view);
    focus(target);
    return target;
  }
  return add(view, place);
}
export const openApp = (app: AppId) => open({ kind: "app", app, url: APPS[app].url });

export const openMessages = (app: MessageAppId) => open({ kind: "messages", app });

export function close(id: string) {
  const view = useWorkspace.getState().views[id];
  if (view?.kind === "messages") forget(view.app);
  change((workspace) => closePanel(workspace, id));
}

/** The desktop's name for the page of a panel. */
export const tabIdOf = (panelId: string) => `workspace:${panelId}`;
export const panelIdOf = (tabId: string) =>
  tabId.startsWith("workspace:") ? tabId.slice("workspace:".length) : null;

/** What the desktop reports about each web page, by panel id. */
export const useTabs = create<Readonly<Record<string, DesktopPreviewTabState>>>(() => ({}));
export function setTab(panelId: string, tab: DesktopPreviewTabState) {
  // Every window hears of every page.
  if (!(panelId in useWorkspace.getState().views)) return;
  useTabs.setState({ [panelId]: tab });
  if (tab.navStatus.kind !== "Success") return;
  const view = useWorkspace.getState().views[panelId];
  if (view?.kind !== "app" && view?.kind !== "web") return;
  const url = urlToKeep(tab.navStatus.url);
  if (url !== null && url !== view.url) show(panelId, { ...view, url });
}

/** Pages that were on screen in this session. The others load when they are first shown. */
export const useAwake = create<ReadonlyArray<string>>(() => []);
export const wake = (panelId: string) => {
  if (!useAwake.getState().includes(panelId))
    useAwake.setState((awake) => [...awake, panelId], true);
};

/** True while the pointer drags something, when pages must not swallow it. */
export const usePointerBusy = create<{ readonly isBusy: boolean }>(() => ({ isBusy: false }));
export const setPointerBusy = (isBusy: boolean) => usePointerBusy.setState({ isBusy });
