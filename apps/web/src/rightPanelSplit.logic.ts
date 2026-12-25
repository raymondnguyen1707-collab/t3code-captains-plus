import {
  type Drop,
  idsOf,
  type Layout,
  placeAtEdge,
  placeBeside,
  readLayout,
  removePanel,
  swapPanels,
} from "./components/workspace/layout.logic";

/** The most tabs the right panel shows at once. It is much narrower than the workspace. */
export const MAX_PANES = 3;
const SLOTS = ["a", "b", "c"] as const;
export const FIRST_SLOT = SLOTS[0];

/**
 * How the right panel is divided. The layout names slots rather than tabs, so a slot that shows
 * another tab, or moves, keeps what it has on screen. The active tab is always in a slot, and
 * that slot is the focused one.
 */
export interface PanelSplit {
  readonly layout: Layout;
  /** The tab each slot of the layout shows. */
  readonly slots: Readonly<Record<string, string>>;
}

interface Tabs {
  readonly surfaces: ReadonlyArray<{ readonly id: string }>;
  readonly activeSurfaceId: string | null;
}
interface SplitTabs extends Tabs {
  readonly split?: PanelSplit;
}

export const slotOf = (split: PanelSplit, surfaceId: string | null): string | null =>
  idsOf(split.layout).find((slot) => split.slots[slot] === surfaceId) ?? null;

const without = (split: PanelSplit, slot: string): PanelSplit | null => {
  const layout = removePanel(split.layout, slot);
  if (layout === null) return null;
  const { [slot]: _removed, ...slots } = split.slots;
  return { layout, slots };
};
const showing = (split: PanelSplit, slot: string, surfaceId: string): PanelSplit => ({
  ...split,
  slots: { ...split.slots, [slot]: surfaceId },
});

/** The split with only slots that show an open tab, each tab once. Null when none is left. */
function cleaned(split: PanelSplit, open: ReadonlySet<string>): PanelSplit | null {
  const seen = new Set<string>();
  let next: PanelSplit | null = split;
  for (const slot of idsOf(split.layout)) {
    const surfaceId = split.slots[slot];
    if (surfaceId !== undefined && open.has(surfaceId) && !seen.has(surfaceId)) seen.add(surfaceId);
    else if (next !== null) next = without(next, slot);
  }
  return next;
}

/** What the panel draws: the split, or the active tab over the whole panel. */
export function splitOf(tabs: SplitTabs): PanelSplit | null {
  const { activeSurfaceId, split, surfaces } = tabs;
  if (activeSurfaceId === null) return null;
  const whole = { layout: FIRST_SLOT, slots: { [FIRST_SLOT]: activeSurfaceId } };
  if (!split) return whole;
  const next = cleaned(split, new Set(surfaces.map(({ id }) => id)));
  if (next === null) return whole;
  if (slotOf(next, activeSurfaceId) !== null) return next;
  return showing(next, idsOf(next.layout)[0]!, activeSurfaceId);
}

/**
 * Follows a change of tabs. A tab that opens or is chosen takes the focused slot. A closed tab
 * takes its slot with it, unless a new tab came in its place, as a page does once it loads.
 */
export function followTabs<State extends SplitTabs>(before: State, after: State): State {
  const { split } = after;
  if (!split || before === after) return after;
  const drop = (): State => {
    const { split: _split, ...rest } = after;
    return rest as State;
  };
  if (after.activeSurfaceId === null) return drop();
  // This change set the split itself.
  if (before.split !== split && slotOf(split, after.activeSurfaceId) !== null) return after;
  if (before.surfaces === after.surfaces && before.activeSurfaceId === after.activeSurfaceId)
    return after;

  const known = new Set(before.surfaces.map(({ id }) => id));
  const open = new Set(after.surfaces.map(({ id }) => id));
  const arrived = after.surfaces.filter(({ id }) => !known.has(id)).map(({ id }) => id);
  let next: PanelSplit = split;
  for (const slot of idsOf(split.layout)) {
    const surfaceId = split.slots[slot];
    if (surfaceId !== "browser:new" || open.has(surfaceId)) continue;
    const page = arrived.find((id) => id.startsWith("browser:"));
    if (page !== undefined && slotOf(next, page) === null) next = showing(next, slot, page);
  }
  const focused = slotOf(split, before.activeSurfaceId);
  const active = after.activeSurfaceId;
  const isClosing = before.activeSurfaceId !== null && !open.has(before.activeSurfaceId);
  if (
    focused !== null &&
    slotOf(next, active) === null &&
    (!isClosing || !known.has(active) || idsOf(next.layout).length === 1)
  )
    next = showing(next, focused, active);
  const rest = cleaned(next, open);
  if (rest === null) return drop();
  return {
    ...after,
    split: rest,
    // The tab that a closing one falls back to may be hidden behind the slots that stay.
    activeSurfaceId: slotOf(rest, active) === null ? rest.slots[idsOf(rest.layout)[0]!]! : active,
  };
}

/** Shows `surfaceId` where it was dropped. Null when that changes nothing. */
export function dropTab(tabs: SplitTabs, surfaceId: string, drop: Drop): PanelSplit | null {
  const split = splitOf(tabs);
  if (!split || !tabs.surfaces.some(({ id }) => id === surfaceId)) return null;
  const from = slotOf(split, surfaceId);
  const shown = idsOf(split.layout);
  if (drop.kind === "onto") {
    if (drop.id === from) return null;
    if (from === null) return showing(split, drop.id, surfaceId);
    return { ...split, layout: swapPanels(split.layout, from, drop.id) };
  }
  const place = (layout: Layout, slot: string) =>
    drop.kind === "edge"
      ? placeAtEdge(layout, slot, drop.side)
      : placeBeside(layout, slot, drop.id, drop.side);
  if (from !== null && shown.length > 1) {
    if (drop.kind === "beside" && drop.id === from) return null;
    const rest = removePanel(split.layout, from);
    return rest === null ? null : { ...split, layout: place(rest, from) };
  }
  const free = SLOTS.find((slot) => !shown.includes(slot));
  if (free === undefined) {
    // No room for one more: it takes the place it was dropped at.
    return drop.kind === "beside" ? showing(split, drop.id, surfaceId) : null;
  }
  let rest = split;
  if (from !== null) {
    // The only tab on screen moves aside for its neighbour.
    const index = tabs.surfaces.findIndex(({ id }) => id === surfaceId);
    const neighbour = tabs.surfaces[index + 1] ?? tabs.surfaces[index - 1];
    if (!neighbour) return null;
    rest = showing(split, from, neighbour.id);
  }
  return { layout: place(rest.layout, free), slots: { ...rest.slots, [free]: surfaceId } };
}

/** Takes a tab off the screen and leaves it open. Null when it is the only one shown. */
export function hideTab(tabs: SplitTabs, surfaceId: string): PanelSplit | null {
  const split = splitOf(tabs);
  const slot = split && slotOf(split, surfaceId);
  if (!split || slot === null || idsOf(split.layout).length < 2) return null;
  return without(split, slot);
}

/** A split read from storage, or null when it is not one. */
export function readSplit(value: unknown, tabs: Tabs): PanelSplit | null {
  if (typeof value !== "object" || value === null) return null;
  const { layout: saved, slots } = value as Record<string, unknown>;
  const layout = readLayout(saved);
  if (layout === null || typeof slots !== "object" || slots === null) return null;
  const ids = idsOf(layout);
  if (new Set(ids).size !== ids.length || ids.some((id) => !SLOTS.some((slot) => slot === id)))
    return null;
  const entries = Object.entries(slots).filter(
    (entry): entry is [string, string] => typeof entry[1] === "string" && ids.includes(entry[0]),
  );
  const split = cleaned(
    { layout, slots: Object.fromEntries(entries) },
    new Set(tabs.surfaces.map(({ id }) => id)),
  );
  return split !== null && slotOf(split, tabs.activeSurfaceId) !== null ? split : null;
}
