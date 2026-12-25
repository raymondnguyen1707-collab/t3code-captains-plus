/* oxlint-disable t3code/no-untranslated-copy -- Dividing the panel belongs to a personal fork and is Vietnamese by design. */
import { scopedThreadKey } from "@t3tools/client-runtime/environment";
import type { ScopedThreadRef } from "@t3tools/contracts";
import { XIcon } from "lucide-react";
import {
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type Ref,
  useEffect,
  useEffectEvent,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";

import { useOwnerWindow } from "~/lib/ownerWindow";
import { cn } from "~/lib/utils";
import { setActivePreviewTab } from "~/previewStateStore";
import { dropTab, slotOf, splitOf } from "~/rightPanelSplit.logic";
import {
  type RightPanelSurface,
  type ThreadRightPanelState,
  useRightPanelStore,
} from "~/rightPanelStore";
import { Button } from "../ui/button";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import { DividerHandle } from "../workspace/DividerHandle";
import {
  dividersOf,
  type Drop,
  dropAt,
  idsOf,
  type Rect,
  rectsOf,
} from "../workspace/layout.logic";
import { PANE_COPY, PanelPaneContext } from "./panelPane";

/** The space between panes, in pixels, which leaves the divider clear of the web pages. */
const GAP = 6;
const SMALLEST = { x: 180, y: 110 } as const;
const START_DISTANCE = 5;

type Point = { readonly x: number; readonly y: number };

/** What the tab strip does with a tab that is dragged out of it. */
export interface RightPanelPanesHandle {
  readonly aim: (surfaceId: string, point: Point) => void;
  /** Whether the tab landed on the panes. */
  readonly drop: (surfaceId: string, point: Point) => boolean;
  readonly begin: () => void;
  readonly end: () => void;
}

export interface RightPanelPanesProps {
  readonly threadRef: ScopedThreadRef;
  readonly state: ThreadRightPanelState;
  /** `surfaces` are the open tabs that no other pane shows. */
  readonly renderSurface: (
    surface: RightPanelSurface,
    surfaces: ReadonlyArray<RightPanelSurface>,
  ) => ReactNode;
}

const styleOf = ({ x, y, width, height }: Rect): CSSProperties => {
  const inset = (isInner: boolean) => (isInner ? GAP / 2 : 0);
  const [left, top] = [inset(x > 0.001), inset(y > 0.001)];
  const [right, bottom] = [inset(x + width < 0.999), inset(y + height < 0.999)];
  return {
    left: `calc(${x * 100}% + ${left}px)`,
    top: `calc(${y * 100}% + ${top}px)`,
    width: `calc(${width * 100}% - ${left + right}px)`,
    height: `calc(${height * 100}% - ${top + bottom}px)`,
  };
};

/** The tabs that the right panel shows, side by side or one above the other. */
export function RightPanelPanes({
  ref,
  threadRef,
  state,
  renderSurface,
  describe,
}: RightPanelPanesProps & {
  readonly ref: Ref<RightPanelPanesHandle>;
  readonly describe: (surface: RightPanelSurface) => {
    readonly title: string;
    /** The title, kept up to date where it is a thread's own. */
    readonly heading: ReactNode;
    readonly icon: ReactNode;
  };
}) {
  const view = useOwnerWindow();
  const stageRef = useRef<HTMLDivElement>(null);
  const [isBusy, setIsBusy] = useState(false);
  const [target, setTarget] = useState<{ readonly box: Rect; readonly isSwap: boolean } | null>(
    null,
  );
  const split = splitOf(state);
  const roomOf = () => stageRef.current?.getBoundingClientRect() ?? null;

  const dropFor = (surfaceId: string, point: Point) => {
    const room = roomOf();
    if (!room || !split) return null;
    const drop: Drop | null = dropAt(
      split.layout,
      { x: point.x - room.x, y: point.y - room.y },
      { width: room.width, height: room.height },
    );
    const next = drop && dropTab(state, surfaceId, drop);
    return drop && next ? { drop, next } : null;
  };
  const aim = (surfaceId: string, point: Point) => {
    const landing = dropFor(surfaceId, point);
    const slot = landing && slotOf(landing.next, surfaceId);
    const rect = landing && slot !== null ? rectsOf(landing.next.layout).get(slot) : undefined;
    const room = roomOf();
    setTarget(
      landing && rect && room
        ? {
            box: {
              x: room.x + rect.x * room.width,
              y: room.y + rect.y * room.height,
              width: rect.width * room.width,
              height: rect.height * room.height,
            },
            isSwap:
              landing.drop.kind === "onto" && split !== null && slotOf(split, surfaceId) !== null,
          }
        : null,
    );
  };
  const drop = (surfaceId: string, point: Point) => {
    const landing = dropFor(surfaceId, point);
    if (!landing) return false;
    useRightPanelStore.getState().splitSurface(threadRef, surfaceId, landing.drop);
    return true;
  };
  const end = () => {
    setIsBusy(false);
    setTarget(null);
  };
  useImperativeHandle(ref, () => ({ aim, drop, end, begin: () => setIsBusy(true) }));

  const focusPane = (surface: RightPanelSurface) => {
    if (!state.isOpen || state.activeSurfaceId === surface.id) return;
    useRightPanelStore.getState().revealSurface(threadRef, surface.id);
    // The tab that agents and shortcuts of this thread act on.
    if (surface.kind === "preview" && surface.resourceId)
      setActivePreviewTab(threadRef, surface.resourceId);
  };

  const surfaceIn = (slot: string) =>
    state.surfaces.find((surface) => surface.id === split?.slots[slot]);
  // A press in a web page reaches this document only as one on its webview, which lies outside.
  const onPagePress = useEffectEvent((event: PointerEvent) => {
    const page = event.target;
    if (!(page instanceof Element) || page.tagName !== "WEBVIEW") return;
    const { x, y, width, height } = page.getBoundingClientRect();
    const center = { x: x + width / 2, y: y + height / 2 };
    for (const pane of stageRef.current?.querySelectorAll<HTMLElement>("[data-panel-pane]") ?? []) {
      const box = pane.getBoundingClientRect();
      if (center.x < box.left || center.x > box.right) continue;
      if (center.y < box.top || center.y > box.bottom) continue;
      const surface = surfaceIn(pane.dataset["panelPane"]!);
      if (surface) focusPane(surface);
    }
  });
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- web pages live outside the panel, so their presses are heard on the window
  useEffect(() => {
    const listener = (event: PointerEvent) => onPagePress(event);
    view.addEventListener("pointerdown", listener, true);
    return () => view.removeEventListener("pointerdown", listener, true);
  }, [view]);

  const startDrag = (event: ReactPointerEvent, surfaceId: string) => {
    if (event.button !== 0 || !event.isPrimary) return;
    if ((event.target as Element).closest("button")) return;
    const from = { x: event.clientX, y: event.clientY };
    const { pointerId } = event;
    let isDragging = false;
    const listeners = new AbortController();
    const { signal } = listeners;
    const stop = () => {
      listeners.abort();
      end();
    };
    view.addEventListener(
      "pointermove",
      (move) => {
        if (move.pointerId !== pointerId) return;
        if (!isDragging) {
          if (Math.hypot(move.clientX - from.x, move.clientY - from.y) < START_DISTANCE) return;
          isDragging = true;
          setIsBusy(true);
        }
        move.preventDefault();
        aim(surfaceId, { x: move.clientX, y: move.clientY });
      },
      { signal },
    );
    view.addEventListener(
      "pointerup",
      (up) => {
        if (up.pointerId !== pointerId) return;
        stop();
        if (isDragging) drop(surfaceId, { x: up.clientX, y: up.clientY });
      },
      { signal },
    );
    view.addEventListener("pointercancel", stop, { signal });
    view.addEventListener("blur", stop, { signal });
    view.addEventListener(
      "keydown",
      (key) => {
        if (key.key !== "Escape" || !isDragging) return;
        key.preventDefault();
        key.stopPropagation();
        stop();
      },
      { signal, capture: true },
    );
  };

  if (!split) return null;
  const rects = rectsOf(split.layout);
  const slots = idsOf(split.layout);
  const isDivided = slots.length > 1;
  const shownIds = new Set(slots.map((slot) => split.slots[slot]));
  return (
    <div ref={stageRef} data-panel-panes className="relative min-h-0 flex-1">
      {/* A fixed order: a pane that moves in the document loses its scroll and focus. */}
      {slots.toSorted().map((slot) => {
        const surface = surfaceIn(slot);
        const rect = rects.get(slot);
        if (!surface || !rect) return null;
        const isFocused = surface.id === state.activeSurfaceId;
        const { title, heading, icon } = describe(surface);
        return (
          <section
            key={slot}
            data-panel-pane={slot}
            aria-label={isDivided ? title : undefined}
            style={styleOf(rect)}
            onPointerDownCapture={() => focusPane(surface)}
            onFocusCapture={() => focusPane(surface)}
            className={cn(
              "absolute flex min-h-0 min-w-0 flex-col overflow-hidden",
              rect.x > 0.001 && "border-l",
              rect.y > 0.001 && "border-t",
            )}
          >
            {isDivided ? (
              <header
                key="header"
                className={cn(
                  "flex h-7 shrink-0 cursor-grab touch-none select-none items-center gap-1.5 border-b pr-1 pl-2.5 text-muted-foreground text-xs",
                  isFocused && "bg-muted/50 text-foreground",
                )}
                onPointerDown={(event) => startDrag(event, surface.id)}
              >
                {icon}
                <h2 className="min-w-0 flex-1 truncate font-medium" dir="auto">
                  {heading}
                </h2>
                <SharedTooltipTrigger
                  side="bottom"
                  label={PANE_COPY.hide}
                  render={
                    <Button
                      size="icon-xs"
                      variant="ghost-muted"
                      aria-label={`${PANE_COPY.hide}: ${title}`}
                      onClick={() =>
                        useRightPanelStore.getState().unsplitSurface(threadRef, surface.id)
                      }
                    />
                  }
                >
                  <XIcon />
                </SharedTooltipTrigger>
              </header>
            ) : null}
            <div
              key="content"
              className="relative flex min-h-0 flex-1 flex-col"
              data-right-panel-surface-content
              data-unfocused-pane={isFocused ? undefined : ""}
            >
              <PanelPaneContext value={{ place: Object.values(rect).join(), isFocused }}>
                {renderSurface(
                  surface,
                  state.surfaces.filter(({ id }) => id === surface.id || !shownIds.has(id)),
                )}
              </PanelPaneContext>
            </div>
          </section>
        );
      })}
      {dividersOf(split.layout).map((divider) => (
        <DividerHandle
          key={`${divider.path.join(".")}:${divider.index}`}
          divider={divider}
          gap={GAP}
          smallest={SMALLEST}
          getRoom={roomOf}
          getLayout={() =>
            useRightPanelStore.getState().byThreadKey[scopedThreadKey(threadRef)]?.split?.layout ??
            null
          }
          onChange={(layout) => useRightPanelStore.getState().setSplitLayout(threadRef, layout)}
          onBusyChange={setIsBusy}
        />
      ))}
      {isBusy
        ? createPortal(
            // Over the web pages, which would otherwise swallow the pointer.
            <div className="fixed inset-0 z-[60]" data-panel-pane-shield>
              {target ? <DropTarget {...target} /> : null}
            </div>,
            view.document.body,
          )
        : null}
    </div>
  );
}

/** The room a release would give, in pixels of the window. */
function DropTarget({ box, isSwap }: { readonly box: Rect; readonly isSwap: boolean }) {
  return (
    <div
      data-panel-drop-target
      className="fixed flex items-center justify-center rounded-md border-2 border-primary bg-primary/20 transition-[left,top,width,height] duration-100 ease-out motion-reduce:transition-none"
      style={{ left: box.x, top: box.y, width: box.width, height: box.height }}
    >
      {isSwap ? (
        <span className="rounded-md bg-primary px-2 py-1 font-medium text-primary-foreground text-xs">
          Đổi chỗ
        </span>
      ) : null}
    </div>
  );
}
