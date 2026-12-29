import { create } from "zustand";

import { previewBridge } from "~/components/preview/previewBridge";
import { useLocalStorage } from "../../hooks/useLocalStorage";
import {
  HUB_GROUP,
  hubPanelId,
  HubPins,
  type HubPin,
  type HubSection,
  togglePin,
} from "./appHub.logic";
import { type GroupedApp, useAppGroups } from "./appGroupsStore";
import { hideMessages, useMessageWindow } from "./messagesStore";
import { type AppId, APPS } from "./workspace.logic";
import { tabIdOf } from "./workspaceStore";

export interface HubApp {
  readonly key: string;
  readonly name: string;
  readonly url: string;
  /** Signs in to a browser profile of its own, which agents do not browse with. */
  readonly isPrivate: boolean;
  readonly description?: string | undefined;
  readonly section?: HubSection | undefined;
}

export const useAppHub = create<{
  readonly isOpen: boolean;
  /** The app on screen, by its key. Null is the first page of the hub. */
  readonly shown: string | null;
  /** The app next to it, when the popup is split. */
  readonly beside: string | null;
  readonly isFinding: boolean;
  /** The pages that were opened, at the address they started at. They run while the popup is closed. */
  readonly pages: ReadonlyArray<HubApp>;
  /** A small picture of each running page, kept in memory only. */
  readonly shots: Readonly<Record<string, string>>;
}>(() => ({ isOpen: false, shown: null, beside: null, isFinding: false, pages: [], shots: {} }));

export type ListedHubApp = HubApp & { readonly entry: GroupedApp };

/** The apps of the hub's group that are on. */
export function useHubApps(): ReadonlyArray<ListedHubApp> {
  const { groups } = useAppGroups();
  const entries = groups.find(({ id }) => id === HUB_GROUP)?.apps ?? [];
  return entries.flatMap((entry): ListedHubApp[] => {
    if (entry.isHidden || entry.kind === "messages") return [];
    const { key, name } = entry;
    if (entry.kind === "link") return [{ key, name, url: entry.url, isPrivate: true, entry }];
    const { url, isPrivate, description, section }: (typeof APPS)[AppId] = APPS[entry.app];
    return [{ key, name, url, isPrivate: isPrivate === true, description, section, entry }];
  });
}

export function useHubPins() {
  const [pins, setPins] = useLocalStorage("t3code:app-hub:pins:v1", [], HubPins);
  return { pins, togglePin: (pin: HubPin) => setPins((saved) => togglePin(saved, pin)) };
}

/** Starts the page of an app, or takes a running one to `url`. */
function running(pages: ReadonlyArray<HubApp>, app: HubApp, url?: string): ReadonlyArray<HubApp> {
  if (pages.some((page) => page.key === app.key)) {
    if (url !== undefined) void previewBridge?.navigate(tabIdOf(hubPanelId(app.key)), url);
    return pages;
  }
  const { key, name, isPrivate } = app;
  return [...pages, { key, name, url: url ?? app.url, isPrivate }];
}

export function openAppHub() {
  hideMessages();
  useAppHub.setState({ isOpen: true });
}
/** The pages keep running. */
export const hideAppHub = () => useAppHub.setState({ isOpen: false, isFinding: false });
export const showHubHome = () =>
  useAppHub.setState({ shown: null, beside: null, isFinding: false });
export const setHubFinding = (isFinding: boolean) => useAppHub.setState({ isFinding });

export function showHubApp(app: HubApp, url?: string) {
  hideMessages();
  useAppHub.setState(({ pages, shown, beside }) => ({
    isOpen: true,
    isFinding: false,
    shown: app.key,
    // The one next to it trades places when it is picked.
    beside: beside === app.key ? shown : beside,
    pages: running(pages, app, url),
  }));
}
export function splitHubApp(app: HubApp) {
  useAppHub.setState(({ pages, shown }) =>
    shown === null || shown === app.key
      ? { isFinding: false }
      : { isFinding: false, beside: app.key, pages: running(pages, app) },
  );
}
/** Takes one of two apps off the screen. Both keep running. */
export const closeHubPane = (key: string) =>
  useAppHub.setState(({ shown, beside }) => ({
    shown: key === shown ? beside : shown,
    beside: null,
  }));

/** Stops the page of an app. */
export const unloadHubApp = (key: string) =>
  useAppHub.setState(({ pages, shots: { [key]: _, ...shots } }) => ({
    pages: pages.filter((page) => page.key !== key),
    shots,
  }));
export const unloadAllHubApps = () =>
  useAppHub.setState({ pages: [], shots: {}, shown: null, beside: null, isFinding: false });
export const setHubShot = (key: string, shot: string) =>
  useAppHub.setState(({ pages, shots }) =>
    pages.some((page) => page.key === key) ? { shots: { ...shots, [key]: shot } } : {},
  );

// The two popups hang from the same corner.
useMessageWindow.subscribe(({ isOpen }) => {
  if (isOpen && useAppHub.getState().isOpen) hideAppHub();
});
