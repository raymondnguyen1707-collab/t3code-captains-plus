import type { ScopedThreadRef } from "@t3tools/contracts";
import { create } from "zustand";

import { type Drop, dropAt, type Rect, rectsOf } from "./layout.logic";
import { addPanel, movePanel, type View, type Workspace } from "./workspace.logic";
import { move, open, setPointerBusy, useWorkspace } from "./workspaceStore";

type Point = { readonly x: number; readonly y: number };
type Source = { readonly kind: "panel"; readonly id: string } | { readonly kind: "thread" };

/** The room a release would give, as fractions of the workspace. */
export const useDropPreview = create<{ readonly rect: Rect | null; readonly isSwap: boolean }>(
  () => ({ rect: null, isSwap: false }),
);

let stage: HTMLElement | null = null;
/** The element that holds the panels, while the workspace is on screen. */
export const setStage = (element: HTMLElement | null) => {
  stage = element;
};
export const stageRect = () => stage?.getBoundingClientRect() ?? null;

function dropFor(source: Source, point: Point): Drop | null {
  const room = stageRect();
  const workspace = useWorkspace.getState();
  // One panel covers the others, so there is nowhere to aim.
  if (!room || workspace.maximized !== null) return null;
  const drop = dropAt(
    workspace.layout,
    { x: point.x - room.x, y: point.y - room.y },
    { width: room.width, height: room.height },
  );
  if (!drop || (source.kind === "panel" && drop.kind !== "edge" && drop.id === source.id))
    return null;
  return drop;
}

const PROBE = "\u0000";
function previewOf(workspace: Workspace, source: Source, drop: Drop): Rect | null {
  if (source.kind === "panel")
    return rectsOf(movePanel(workspace, source.id, drop).layout).get(source.id) ?? null;
  if (drop.kind === "onto" && workspace.views[drop.id]?.kind === "empty")
    return rectsOf(workspace.layout).get(drop.id) ?? null;
  return rectsOf(addPanel(workspace, PROBE, { kind: "empty" }, drop).layout).get(PROBE) ?? null;
}

function aim(source: Source, point: Point) {
  const drop = dropFor(source, point);
  useDropPreview.setState({
    rect: drop && previewOf(useWorkspace.getState(), source, drop),
    isSwap: drop?.kind === "onto" && source.kind === "panel",
  });
  return drop;
}
const clear = () => useDropPreview.setState({ rect: null, isSwap: false });

const START_DISTANCE = 5;

/** Drags a panel by its header. A press without movement stays a click. */
export function startPanelDrag(event: PointerEvent, id: string) {
  if (event.button !== 0 || !event.isPrimary) return;
  const source: Source = { kind: "panel", id };
  const from: Point = { x: event.clientX, y: event.clientY };
  let isDragging = false;
  const listeners = new AbortController();
  const { signal } = listeners;
  const end = () => {
    listeners.abort();
    clear();
    if (!isDragging) return;
    setPointerBusy(false);
    document.documentElement.style.removeProperty("cursor");
  };
  window.addEventListener(
    "pointermove",
    (next) => {
      if (next.pointerId !== event.pointerId) return;
      if (!isDragging) {
        if (Math.hypot(next.clientX - from.x, next.clientY - from.y) < START_DISTANCE) return;
        isDragging = true;
        setPointerBusy(true);
        document.documentElement.style.setProperty("cursor", "grabbing");
      }
      next.preventDefault();
      aim(source, { x: next.clientX, y: next.clientY });
    },
    { signal },
  );
  window.addEventListener(
    "pointerup",
    (next) => {
      if (next.pointerId !== event.pointerId) return;
      const drop = isDragging ? dropFor(source, { x: next.clientX, y: next.clientY }) : null;
      end();
      if (drop) move(id, drop);
    },
    { signal },
  );
  window.addEventListener("pointercancel", end, { signal });
  window.addEventListener("blur", end, { signal });
  window.addEventListener(
    "keydown",
    (key) => {
      if (key.key !== "Escape" || !isDragging) return;
      key.preventDefault();
      key.stopPropagation();
      end();
    },
    { signal, capture: true },
  );
}

/** Takes threads dragged out of the sidebar, except over a composer, which quotes them. */
export const threadDropArea = {
  over: (point: Point | null) => {
    if (point === null) clear();
    else aim({ kind: "thread" }, point);
  },
  drop: (point: Point, threads: ReadonlyArray<ScopedThreadRef>): boolean => {
    const drop = dropFor({ kind: "thread" }, point);
    clear();
    const [first, ...rest] = threads;
    if (!drop || !first) return false;
    const viewOf = ({ environmentId, threadId }: ScopedThreadRef): View => ({
      kind: "thread",
      environmentId,
      threadId,
    });
    open(viewOf(first), drop);
    for (const thread of rest) open(viewOf(thread));
    return true;
  },
};
