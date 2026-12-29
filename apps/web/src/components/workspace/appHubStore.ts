import { create } from "zustand";

import { HUB_GROUP } from "./appHub.logic";
import { useAppGroups } from "./appGroupsStore";
import { hideMessages, useMessageWindow } from "./messagesStore";
import { APPS } from "./workspace.logic";

export interface HubApp {
  readonly key: string;
  readonly name: string;
  readonly url: string;
  /** Signs in to a browser profile of its own, which agents do not browse with. */
  readonly isPrivate: boolean;
}

const SELECTED_KEY = "t3code:app-hub:selected:v1";

export const useAppHub = create<{
  readonly isOpen: boolean;
  /** The app last shown, by its key. */
  readonly selected: string | null;
  /** The pages that were opened. They keep running while the popup is closed. */
  readonly pages: ReadonlyArray<HubApp>;
}>(() => ({ isOpen: false, selected: localStorage.getItem(SELECTED_KEY), pages: [] }));

/** The apps of the hub's group that are on, in the order of the sidebar settings. */
export function useHubApps() {
  const { groups } = useAppGroups();
  return (groups.find(({ id }) => id === HUB_GROUP)?.apps ?? []).flatMap((entry) => {
    if (entry.isHidden || entry.kind === "messages") return [];
    const app: HubApp =
      entry.kind === "app"
        ? {
            key: entry.key,
            name: entry.name,
            url: APPS[entry.app].url,
            isPrivate: APPS[entry.app].isPrivate === true,
          }
        : { key: entry.key, name: entry.name, url: entry.url, isPrivate: true };
    return [{ ...app, entry }];
  });
}

/** Shows the popup on an app, and starts its page the first time. */
export function showHubApp({ key, name, url, isPrivate }: HubApp) {
  hideMessages();
  localStorage.setItem(SELECTED_KEY, key);
  useAppHub.setState(({ pages }) => ({
    isOpen: true,
    selected: key,
    pages: pages.some((page) => page.key === key)
      ? pages
      : [...pages, { key, name, url, isPrivate }],
  }));
}
/** The pages keep running. */
export const hideAppHub = () => useAppHub.setState({ isOpen: false });
/** Stops the page of an app. */
export const unloadHubApp = (key: string) =>
  useAppHub.setState(({ pages }) => ({ pages: pages.filter((page) => page.key !== key) }));

// The two popups hang from the same corner.
useMessageWindow.subscribe(({ isOpen }) => {
  if (isOpen && useAppHub.getState().isOpen) hideAppHub();
});
