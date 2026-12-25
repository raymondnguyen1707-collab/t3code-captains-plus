import type { ThreadRightPanelState } from "../../rightPanelStore";
import { type PanelSplit, slotOf, splitOf } from "../../rightPanelSplit.logic";
import { idsOf, readLayout } from "../workspace/layout.logic";
import { urlToKeep } from "../workspace/workspace.logic";

/** A web page of a divided panel, enough to open it again. */
export interface SavedPage {
  readonly url: string;
  readonly profileId?: string;
}
/** A divided panel with web pages, which the server forgets when it stops. */
export interface SavedPanel {
  /** The server run whose tabs the slots name. */
  readonly epoch: string;
  readonly split: PanelSplit;
  readonly activeSlot: string;
  /** By slot. */
  readonly pages: Readonly<Record<string, SavedPage>>;
}

/** A sign-in page can hold a one-time code, so its site is opened from the start. */
export function pageUrl(url: string): string | null {
  if (!/^https?:/i.test(url) || !URL.canParse(url)) return null;
  return urlToKeep(url) ?? `${new URL(url).origin}/`;
}

/** What to keep of a panel, or null when nothing in it would be lost. */
export function savedPanelOf(
  epoch: string,
  panel: ThreadRightPanelState,
  pageOf: (tabId: string) => { readonly url: string; readonly profileId?: string } | null,
): SavedPanel | null {
  const split = splitOf(panel);
  if (!panel.isOpen || !split || idsOf(split.layout).length < 2) return null;
  const activeSlot = slotOf(split, panel.activeSurfaceId);
  const pages: Record<string, SavedPage> = {};
  for (const slot of idsOf(split.layout)) {
    const surface = panel.surfaces.find(({ id }) => id === split.slots[slot]);
    const page =
      surface?.kind === "preview" && surface.resourceId ? pageOf(surface.resourceId) : null;
    const url = page && pageUrl(page.url);
    if (page && url) pages[slot] = page.profileId ? { url, profileId: page.profileId } : { url };
  }
  return activeSlot !== null && Object.keys(pages).length > 0
    ? { epoch, split, activeSlot, pages }
    : null;
}

const record = (value: unknown) =>
  typeof value === "object" && value !== null ? (value as Record<string, unknown>) : null;

export function readSavedPanel(value: unknown): SavedPanel | null {
  const saved = record(value);
  const split = record(saved?.["split"]);
  const layout = readLayout(split?.["layout"]);
  const slots = record(split?.["slots"]);
  const pages = record(saved?.["pages"]);
  const { epoch, activeSlot } = saved ?? {};
  if (!layout || !slots || !pages || typeof epoch !== "string" || typeof activeSlot !== "string")
    return null;
  const texts = Object.entries(slots).filter(
    (entry): entry is [string, string] => typeof entry[1] === "string",
  );
  return {
    epoch,
    activeSlot,
    split: { layout, slots: Object.fromEntries(texts) },
    pages: Object.fromEntries(
      Object.entries(pages).flatMap(([slot, page]) => {
        const { url, profileId } = record(page) ?? {};
        const kept = typeof url === "string" ? pageUrl(url) : null;
        if (kept === null) return [];
        return [[slot, typeof profileId === "string" ? { url: kept, profileId } : { url: kept }]];
      }),
    ),
  };
}
