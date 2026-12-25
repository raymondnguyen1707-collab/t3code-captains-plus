/* oxlint-disable t3code/no-untranslated-copy -- This page belongs to a personal fork and is Vietnamese by design. */
import type { KeyboardEvent as ReactKeyboardEvent, PointerEvent as ReactPointerEvent } from "react";

import { cn } from "~/lib/utils";
import { type Axis, centerDivider, type Divider, type Layout, moveDivider } from "./layout.logic";

const percent = (value: number) => `${value * 100}%`;

/** The line between two panels: drag it, use the arrow keys, or double-click for equal halves. */
export function DividerHandle(props: {
  readonly divider: Divider;
  readonly gap: number;
  readonly smallest: Readonly<Record<Axis, number>>;
  /** The box that the layout fills. */
  readonly getRoom: () => DOMRect | null;
  readonly getLayout: () => Layout | null;
  readonly onChange: (layout: Layout) => void;
  readonly onBusyChange: (isBusy: boolean) => void;
}) {
  const { divider, gap, getLayout, getRoom, onBusyChange, onChange, smallest } = props;
  const { axis, rect, length } = divider;
  const isX = axis === "x";
  /** Pixels along the axis as a share of the split. */
  const shareOf = (pixels: number) => {
    const room = getRoom();
    return room ? pixels / (length * (isX ? room.width : room.height)) : 0;
  };
  const resize = (layout: Layout, by: number) =>
    onChange(moveDivider(layout, divider, shareOf(by), shareOf(smallest[axis])));

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    const start = getLayout();
    if (event.button !== 0 || start === null) return;
    event.preventDefault();
    const handle: HTMLElement = event.currentTarget;
    const from = isX ? event.clientX : event.clientY;
    handle.setPointerCapture(event.pointerId);
    handle.focus({ preventScroll: true });
    onBusyChange(true);
    const listeners = new AbortController();
    const { signal } = listeners;
    const end = () => {
      listeners.abort();
      onBusyChange(false);
    };
    handle.addEventListener(
      "pointermove",
      (move) => resize(start, (isX ? move.clientX : move.clientY) - from),
      { signal },
    );
    handle.addEventListener("lostpointercapture", end, { signal });
  };
  const onKeyDown = (event: ReactKeyboardEvent) => {
    const step = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[event.key];
    const isAlong = isX === (event.key === "ArrowLeft" || event.key === "ArrowRight");
    const current = getLayout();
    if (!step || !isAlong || current === null) return;
    event.preventDefault();
    resize(current, step * (event.shiftKey ? 80 : 20));
  };
  return (
    <div
      role="separator"
      tabIndex={0}
      aria-orientation={isX ? "vertical" : "horizontal"}
      aria-label="Đổi kích thước panel, bấm đúp để chia đều"
      onPointerDown={onPointerDown}
      onKeyDown={onKeyDown}
      onDoubleClick={() => {
        const current = getLayout();
        if (current !== null) onChange(centerDivider(current, divider));
      }}
      style={
        isX
          ? {
              left: `calc(${percent(rect.x)} - ${gap / 2}px)`,
              top: percent(rect.y),
              width: gap,
              height: percent(rect.height),
            }
          : {
              left: percent(rect.x),
              top: `calc(${percent(rect.y)} - ${gap / 2}px)`,
              width: percent(rect.width),
              height: gap,
            }
      }
      className={cn(
        "group absolute z-10 flex touch-none items-center justify-center outline-none",
        isX ? "cursor-col-resize" : "cursor-row-resize",
      )}
    >
      <span
        className={cn(
          "rounded-full bg-primary opacity-0 transition-opacity group-hover:opacity-60 group-focus-visible:opacity-100 group-active:opacity-100",
          isX ? "h-10 w-1" : "h-1 w-10",
        )}
      />
    </div>
  );
}
