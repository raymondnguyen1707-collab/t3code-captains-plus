import { windowKey } from "~/appWindow";

/** The sidebar group whose apps share one popup. */
export const HUB_GROUP = "PATI Apps";

const PANEL_PREFIX = "hub-";
/** Names the hub's page of an app the way the panels of the workspace are named. */
export const hubPanelId = (key: string) => windowKey(`${PANEL_PREFIX}${key}`);
/** Whether this is a hub page of this window. The desktop tells every window of every page. */
export const isHubPanel = (panelId: string) =>
  panelId.startsWith(PANEL_PREFIX) &&
  hubPanelId(panelId.slice(PANEL_PREFIX.length).split("@")[0]!) === panelId;
