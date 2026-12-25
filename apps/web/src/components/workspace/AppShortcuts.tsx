/* oxlint-disable t3code/no-untranslated-copy -- This page belongs to a personal fork and is Vietnamese by design. */
import { rectSortingStrategy, SortableContext } from "@dnd-kit/sortable";
import { useLocation, useNavigate } from "@tanstack/react-router";
import { ChevronDownIcon, ChevronRightIcon } from "lucide-react";

import { cn } from "~/lib/utils";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import { useSidebar } from "../ui/sidebar";
import { toggleGroup } from "./appGroups.logic";
import { AppGroupsDnd, groupDragId, useSortablePart } from "./AppGroupsDnd";
import { type GroupedApp, type ShownGroup, useAppGroups } from "./appGroupsStore";
import {
  hideMessages,
  NO_MESSAGES,
  showMessages,
  useConnected,
  useMessages,
  useMessageWindow,
} from "./messagesStore";
import { useAppsElsewhere } from "./messagesSync";
import { AppIcon, MessageIcon } from "./ViewIcon";
import { focusedOf } from "./workspace.logic";
import { openApp, useWorkspace } from "./workspaceStore";

const FOCUS = "outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset";

export const GroupedAppIcon = (props: { readonly app: GroupedApp; readonly className?: string }) =>
  props.app.kind === "app" ? (
    <AppIcon app={props.app.app} className={props.className} />
  ) : (
    <MessageIcon app={props.app.app} className={props.className} />
  );

/**
 * The user's apps in the sidebar. An open group has a line of its own. Folded ones are only their
 * names, side by side. Apps and groups can be dragged; the rest is done in Settings.
 */
export function AppShortcuts() {
  const { groups, change } = useAppGroups();
  const shown = groups
    .map((group) => ({ ...group, apps: group.apps.filter(({ isHidden }) => !isHidden) }))
    .filter(({ apps }) => apps.length > 0);
  const isOnWorkspace = useLocation({
    select: ({ pathname }) => /^\/workspace\/?$/.test(pathname),
  });
  const used = useWorkspace((state) => {
    const id = focusedOf(state);
    const view = id === null ? undefined : state.views[id];
    return view?.kind === "app" ? `app:${view.app}` : null;
  });
  const talking = useMessageWindow((state) => state.app);
  if (shown.length === 0) return null;
  return (
    <AppGroupsDnd
      change={change}
      renderDragged={(dragged) => {
        if ("group" in dragged)
          return (
            <span className="rounded-md bg-popover px-2 py-1 text-xs shadow-md">
              {shown.find(({ id }) => id === dragged.group)?.name}
            </span>
          );
        const app = shown.flatMap(({ apps }) => apps).find(({ key }) => key === dragged.app);
        return app ? <GroupedAppIcon app={app} className="size-5 shadow-md" /> : null;
      }}
    >
      <nav aria-label="App" className="flex flex-wrap gap-x-1 gap-y-0.5">
        <SortableContext
          items={shown.map(({ id }) => groupDragId(id))}
          strategy={rectSortingStrategy}
        >
          {shown.map((group) => (
            <Group
              key={group.id}
              group={group}
              open={[isOnWorkspace ? used : null, talking && `messages:${talking}`]}
              onToggle={() => change((state) => toggleGroup(state, group.id))}
            />
          ))}
        </SortableContext>
      </nav>
    </AppGroupsDnd>
  );
}

function Group(props: {
  readonly group: ShownGroup;
  /** Keys of the apps on screen. */
  readonly open: ReadonlyArray<string | null>;
  readonly onToggle: () => void;
}) {
  const { group } = props;
  const { ref, handle, style, isDragging, isTarget } = useSortablePart(groupDragId(group.id));
  const unread = useMessages((messages) =>
    group.apps.reduce(
      (sum, app) => sum + (app.kind === "messages" ? (messages[app.app]?.unread ?? 0) : 0),
      0,
    ),
  );
  const Chevron = group.isCollapsed ? ChevronRightIcon : ChevronDownIcon;
  return (
    <div
      ref={ref}
      style={style}
      className={cn(
        "flex min-w-0 rounded-lg",
        !group.isCollapsed && "basis-full items-start",
        isDragging && "opacity-40",
        isTarget && "bg-sidebar-row-hover",
      )}
    >
      <button
        type="button"
        {...handle}
        aria-expanded={!group.isCollapsed}
        aria-label={unread > 0 ? `${group.name}, ${unread} tin chưa đọc` : group.name}
        onClick={props.onToggle}
        className={cn(
          "flex h-7 min-w-0 cursor-pointer items-center gap-0.5 rounded-lg px-1 text-sidebar-muted-foreground text-xs hover:text-sidebar-foreground",
          !group.isCollapsed && "w-24 shrink-0",
          FOCUS,
        )}
      >
        <Chevron aria-hidden className="size-3 shrink-0" />
        <span className="min-w-0 truncate">{group.name}</span>
        {group.isCollapsed && unread > 0 ? (
          <span className="ms-1 rounded-full bg-destructive px-1 font-medium text-3xs text-white leading-4 tabular-nums">
            {unread > 99 ? "99+" : unread}
          </span>
        ) : null}
      </button>
      {group.isCollapsed ? null : (
        <div className="flex min-w-0 flex-1 flex-wrap justify-end gap-0.5">
          <SortableContext items={group.apps.map(({ key }) => key)} strategy={rectSortingStrategy}>
            {group.apps.map((app) => (
              <Shortcut key={app.key} app={app} isOpen={props.open.includes(app.key)} />
            ))}
          </SortableContext>
        </div>
      )}
    </div>
  );
}

function Shortcut({ app, isOpen }: { readonly app: GroupedApp; readonly isOpen: boolean }) {
  const navigate = useNavigate();
  const { isMobile, setOpenMobile } = useSidebar();
  const { ref, handle, style, isDragging } = useSortablePart(app.key);
  const messageApp = app.kind === "messages" ? app.app : null;
  const { unread, isNew } = useMessages((state) =>
    messageApp === null ? NO_MESSAGES : (state[messageApp] ?? NO_MESSAGES),
  );
  const isConnected = useConnected(
    (connected) => messageApp === null || connected.includes(messageApp),
  );
  const isElsewhere = useAppsElsewhere(
    (state) => messageApp !== null && state[messageApp] !== undefined,
  );
  const news = unread > 0 ? `${unread} tin chưa đọc` : isNew ? "có tin mới" : null;
  const label = news ? `${app.name}, ${news}` : app.name;
  const tip = !isConnected
    ? `Nối ${app.name}`
    : isElsewhere
      ? `${label} · đang ở cửa sổ khác, bấm để chuyển về đây`
      : label;
  return (
    <SharedTooltipTrigger
      side="bottom"
      label={tip}
      render={
        <button
          type="button"
          {...handle}
          ref={(node) => {
            ref(node);
            handle.ref(node);
          }}
          style={style}
          aria-label={label}
          aria-current={isOpen ? "page" : undefined}
          onClick={() => {
            if (app.kind === "messages" && isOpen) return hideMessages();
            if (isMobile) setOpenMobile(false);
            if (app.kind === "messages") return showMessages(app.app);
            openApp(app.app);
            void navigate({ to: "/workspace" });
          }}
          className={cn(
            "flex size-7 cursor-pointer items-center justify-center rounded-lg border border-transparent hover:bg-sidebar-row-hover",
            isOpen && "border-primary/40 bg-primary/12",
            isDragging && "opacity-40",
            FOCUS,
          )}
        >
          <span className="relative">
            <GroupedAppIcon app={app} className={cn(!isConnected && "opacity-50 grayscale")} />
            {news ? (
              <span
                aria-hidden
                className={cn(
                  "absolute rounded-full bg-destructive text-white",
                  unread > 0
                    ? "-top-2 left-2 min-w-4 px-1 text-center font-medium text-3xs leading-4 tabular-nums"
                    : "-top-0.5 -right-0.5 size-2",
                )}
              >
                {unread > 99 ? "99+" : unread > 0 ? unread : null}
              </span>
            ) : null}
          </span>
        </button>
      }
    />
  );
}
