import * as Schema from "effect/Schema";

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

export interface HubSection {
  readonly name: string;
  /** A few letters for the narrow column of icons. */
  readonly short: string;
}

/**
 * The apps under the section each one names, the sections in the order they are first met. An app
 * that names none comes last.
 */
export function sectionsOf<T extends { readonly section?: HubSection | undefined }>(
  apps: ReadonlyArray<T>,
) {
  const rest: HubSection = apps.some((app) => app.section)
    ? { name: "Khác", short: "···" }
    : { name: "Tất cả app", short: "" };
  const byName = new Map<string, { readonly section: HubSection; readonly apps: T[] }>();
  const unnamed: T[] = [];
  for (const app of apps) {
    if (!app.section) {
      unnamed.push(app);
      continue;
    }
    const known = byName.get(app.section.name);
    if (known) known.apps.push(app);
    else byName.set(app.section.name, { section: app.section, apps: [app] });
  }
  return [...byName.values(), ...(unnamed.length > 0 ? [{ section: rest, apps: unnamed }] : [])];
}

const Pin = Schema.Struct({ appKey: Schema.String, title: Schema.String, url: Schema.String });
export type HubPin = typeof Pin.Type;
export const HubPins = Schema.Array(Pin);

export const isPinned = (pins: ReadonlyArray<HubPin>, appKey: string, url: string) =>
  pins.some((pin) => pin.appKey === appKey && pin.url === url);

/** Pins a page of an app, or takes the pin off. */
export const togglePin = (pins: ReadonlyArray<HubPin>, pin: HubPin): ReadonlyArray<HubPin> =>
  isPinned(pins, pin.appKey, pin.url)
    ? pins.filter((other) => other.appKey !== pin.appKey || other.url !== pin.url)
    : [...pins, pin];

const plain = (words: string) =>
  words
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/đ/gi, "d")
    .toLowerCase();

/** Whether the typed words are in one of the texts, with or without Vietnamese marks. */
export const matchesQuery = (query: string, ...texts: ReadonlyArray<string | undefined>) =>
  plain(texts.join(" ")).includes(plain(query.trim()));
