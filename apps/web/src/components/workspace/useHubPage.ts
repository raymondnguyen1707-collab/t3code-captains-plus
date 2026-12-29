import { hubPanelId } from "./appHub.logic";
import type { HubApp } from "./appHubStore";
import { urlToKeep } from "./workspace.logic";
import { useTabs } from "./workspaceStore";

/** What the page of an app shows now. */
export function useHubPage(app: HubApp) {
  const nav = useTabs((tabs) => tabs[hubPanelId(app.key)]?.navStatus);
  const loaded = nav && nav.kind !== "Idle" ? nav : null;
  return {
    hasFailed: nav?.kind === "LoadFailed",
    title: loaded?.title || app.name,
    /** Null on a sign-in page or with a one-time code, which is never pinned or passed on. */
    url: loaded ? urlToKeep(loaded.url) : null,
  };
}
