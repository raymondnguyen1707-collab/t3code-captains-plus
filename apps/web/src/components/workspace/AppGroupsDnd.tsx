import {
  closestCenter,
  type CollisionDetection,
  DndContext,
  type DragEndEvent,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  pointerWithin,
  TouchSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import { sortableKeyboardCoordinates, useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { type ReactNode, useState } from "react";
import { createPortal } from "react-dom";

import { type AppGroups, moveApp, moveGroup } from "./appGroups.logic";

const GROUP = "group:";
export const groupDragId = (id: string) => `${GROUP}${id}`;
const groupIn = (dragId: string) => (dragId.startsWith(GROUP) ? dragId.slice(GROUP.length) : null);

/** Groups trade places with groups. An app goes to the place of another, or into a group. */
const collisions: CollisionDetection = (args) => {
  const isGroup = groupIn(String(args.active.id)) !== null;
  const droppableContainers = args.droppableContainers.filter(
    ({ id }) => !isGroup || groupIn(String(id)) !== null,
  );
  if (isGroup) return closestCenter({ ...args, droppableContainers });
  const under = pointerWithin({ ...args, droppableContainers });
  // The app under the pointer counts before the group around it.
  const app = under.find(({ id }) => groupIn(String(id)) === null);
  if (app) return [app];
  return under.length > 0 ? under : closestCenter({ ...args, droppableContainers });
};

export function AppGroupsDnd(props: {
  readonly change: (next: (state: AppGroups) => AppGroups) => void;
  /** What follows the pointer. */
  readonly renderDragged: (
    dragged: { readonly app: string } | { readonly group: string },
  ) => ReactNode;
  readonly children: ReactNode;
}) {
  const [dragged, setDragged] = useState<string | null>(null);
  const sensors = useSensors(
    // Below this distance a press is a click, which opens the app.
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 6 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
      // Enter opens the app or the group, so only Space picks it up.
      keyboardCodes: { start: ["Space"], cancel: ["Escape"], end: ["Space", "Enter"] },
    }),
  );
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    setDragged(null);
    if (over === null || active.id === over.id) return;
    const from = String(active.id);
    const to = String(over.id);
    const group = groupIn(from);
    const onto = groupIn(to);
    props.change((state) =>
      group !== null
        ? onto === null
          ? state
          : moveGroup(state, group, onto)
        : moveApp(state, from, onto === null ? { app: to } : { group: onto }),
    );
  };
  const group = dragged === null ? null : groupIn(dragged);
  return (
    <DndContext
      sensors={sensors}
      collisionDetection={collisions}
      onDragStart={({ active }) => setDragged(String(active.id))}
      onDragCancel={() => setDragged(null)}
      onDragEnd={onDragEnd}
    >
      {props.children}
      {createPortal(
        <DragOverlay dropAnimation={null} className="pointer-events-none">
          {dragged === null
            ? null
            : props.renderDragged(group === null ? { app: dragged } : { group })}
        </DragOverlay>,
        document.body,
      )}
    </DndContext>
  );
}

/** The parts of `useSortable` that a row or button spreads on itself. */
export function useSortablePart(id: string) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
    isOver,
    active,
  } = useSortable({ id });
  return {
    ref: setNodeRef,
    handle: { ...attributes, ...listeners, ref: setActivatorNodeRef },
    style: { transform: CSS.Translate.toString(transform), transition },
    isDragging,
    /** An app is over this, not another group. */
    isTarget: isOver && active !== null && groupIn(String(active.id)) === null,
  };
}
