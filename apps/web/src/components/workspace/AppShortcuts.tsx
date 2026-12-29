/* oxlint-disable t3code/no-untranslated-copy -- This page belongs to a personal fork and is Vietnamese by design. */
import { rectSortingStrategy, SortableContext } from "@dnd-kit/sortable";
import { useLocation, useNavigate } from "@tanstack/react-router";
import { ChevronDownIcon, ChevronRightIcon } from "lucide-react";

import { cn } from "~/lib/utils";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import { useSidebar } from "../ui/sidebar";
import { AddApps } from "./AddApps";
import { HUB_GROUP } from "./appHub.logic";
import { toggleGroup } from "./appGroups.logic";
import { AppGroupsDnd, groupDragId, useSortablePart } from "./AppGroupsDnd";
import { type GroupedApp, type ShownGroup, useAppGroups } from "./appGroupsStore";
import { useHasMessageBar } from "./MessageBar";
import { AppIcon, LinkIcon, MessageIcon } from "./ViewIcon";
import { focusedOf } from "./workspace.logic";
import { open, openApp, useWorkspace } from "./workspaceStore";

const FOCUS = "outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset";

export const GroupedAppIcon = (props: { readonly app: GroupedApp; readonly className?: string }) =>
  props.app.kind === "app" ? (
    <AppIcon app={props.app.app} className={props.className} />
  ) : props.app.kind === "messages" ? (
    <MessageIcon app={props.app.app} className={props.className} />
  ) : (
    <LinkIcon name={props.app.name} className={props.className} />
  );

/**
 * The user's apps in the sidebar. An open group has a line of its own. Folded ones are only their
 * names, side by side. Apps and groups can be dragged; the rest is done in Settings. Message apps
 * are in the top bar, and so is the group of the app hub.
 */
export function AppShortcuts() {
  const { groups, change } = useAppGroups();
  const hasHub = useHasMessageBar();
  const shown = groups
    .map((group) => ({
      ...group,
      apps: group.apps.filter(({ kind, isHidden }) => kind !== "messages" && !isHidden),
    }))
    // Social keeps its line, which has the "+".
    .filter(
      ({ id, apps }) => id === "Social" || (apps.length > 0 && !(hasHub && id === HUB_GROUP)),
    );
  const isOnWorkspace = useLocation({
    select: ({ pathname }) => /^\/workspace\/?$/.test(pathname),
  });
  const used = useWorkspace((state) => {
    const id = focusedOf(state);
    const view = id === null ? undefined : state.views[id];
    if (view?.kind === "web") return view.site ? `link:${view.site}` : null;
    return view?.kind === "app" ? `app:${view.app}` : null;
  });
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
              used={isOnWorkspace ? used : null}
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
  /** The key of the app in use. */
  readonly used: string | null;
  readonly onToggle: () => void;
}) {
  const { group } = props;
  const { ref, handle, style, isDragging, isTarget } = useSortablePart(groupDragId(group.id));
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
        onClick={props.onToggle}
        className={cn(
          "flex h-7 min-w-0 cursor-pointer items-center gap-0.5 rounded-lg px-1 text-sidebar-muted-foreground text-xs hover:text-sidebar-foreground",
          !group.isCollapsed && "w-24 shrink-0",
          FOCUS,
        )}
      >
        <Chevron aria-hidden className="size-3 shrink-0" />
        <span className="min-w-0 truncate">{group.name}</span>
      </button>
      {group.isCollapsed ? null : (
        <div className="flex min-w-0 flex-1 flex-wrap justify-end gap-0.5">
          <SortableContext items={group.apps.map(({ key }) => key)} strategy={rectSortingStrategy}>
            {group.apps.map((app) => (
              <Shortcut key={app.key} app={app} isOpen={props.used === app.key} />
            ))}
          </SortableContext>
          {group.id === "Social" ? (
            <AddApps
              trigger={
                <button
                  type="button"
                  aria-label="Thêm mạng xã hội"
                  className={cn(
                    "flex size-7 cursor-pointer items-center justify-center rounded-lg text-sidebar-muted-foreground hover:bg-sidebar-row-hover hover:text-sidebar-foreground",
                    FOCUS,
                  )}
                />
              }
            />
          ) : null}
        </div>
      )}
    </div>
  );
}

function Shortcut({ app, isOpen }: { readonly app: GroupedApp; readonly isOpen: boolean }) {
  const navigate = useNavigate();
  const { isMobile, setOpenMobile } = useSidebar();
  const { ref, handle, style, isDragging } = useSortablePart(app.key);
  return (
    <SharedTooltipTrigger
      side="bottom"
      label={`Mở ${app.name} trong Workspace`}
      render={
        <button
          type="button"
          {...handle}
          ref={(node) => {
            ref(node);
            handle.ref(node);
          }}
          style={style}
          aria-label={app.name}
          aria-current={isOpen ? "page" : undefined}
          onClick={() => {
            if (app.kind === "messages") return;
            if (isMobile) setOpenMobile(false);
            if (app.kind === "app") openApp(app.app);
            else open({ kind: "web", url: app.url, isPrivate: true, site: app.id });
            void navigate({ to: "/workspace" });
          }}
          className={cn(
            "flex size-7 cursor-pointer items-center justify-center rounded-lg border border-transparent hover:bg-sidebar-row-hover",
            isOpen && "border-primary/40 bg-primary/12",
            isDragging && "opacity-40",
            FOCUS,
          )}
        >
          <GroupedAppIcon app={app} />
        </button>
      }
    />
  );
}
