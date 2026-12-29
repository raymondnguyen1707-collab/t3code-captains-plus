/* oxlint-disable t3code/no-untranslated-copy -- This page belongs to a personal fork and is Vietnamese by design. */
import type { ScopedThreadRef } from "@t3tools/contracts";
import { useBlocker, useNavigate } from "@tanstack/react-router";
import { LayoutGridIcon, PlusIcon } from "lucide-react";
import { type CSSProperties, useEffect, useEffectEvent, useRef } from "react";
import { createPortal } from "react-dom";

import { isElectron } from "~/env";
import { cn } from "~/lib/utils";
import { observeResize } from "../../lib/observeResize";
import { workspaceAreaProps } from "../../lib/workspaceFocus";
import { buildThreadRouteParams, resolveThreadRouteTarget } from "../../threadRoutes";
import { setThreadDropArea } from "../chat/threadContextDrag";
import { Button } from "../ui/button";
import { Menu, MenuItem, MenuPopup, MenuTrigger } from "../ui/menu";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import { SidebarInset } from "../ui/sidebar";
import { WorkspacePageHeader } from "../WorkspacePageHeader";
import { DividerHandle } from "./DividerHandle";
import { setStage, stageRect, threadDropArea, useDropPreview } from "./drag";
import { Launcher } from "./Launcher";
import { dividersOf, idsOf, MAX_PANELS, type Rect, rectsOf, type Template } from "./layout.logic";
import { HUB_GROUP } from "./appHub.logic";
import { useHasMessageBar } from "./MessageBar";
import { AppIcon } from "./ViewIcon";
import { WorkspaceStats } from "./WorkspaceStats";
import { APPS, focusedOf, type View } from "./workspace.logic";
import {
  add,
  arrangeAll,
  focus,
  open,
  openApp,
  restore,
  setLayout,
  setPointerBusy,
  setWorkspaceAspect,
  setWorkspaceOpen,
  toggleMaximized,
  useWorkspace,
} from "./workspaceStore";
import { useAppGroups } from "./appGroupsStore";
import { focusWebPage } from "./WorkspaceWebHost";
import { PRESENCE_TEXT, usePanelInfo, WorkspacePanel } from "./WorkspacePanel";

/** The space between panels, in pixels. */
const GAP = 8;
const SMALLEST = { x: 220, y: 140 } as const;
const WHOLE: Rect = { x: 0, y: 0, width: 1, height: 1 };

const TEMPLATE_NAMES: Readonly<Record<Template, string>> = {
  grid: "Lưới đều",
  columns: "Các cột",
  main: "Một panel chính",
};

const percent = (value: number) => `${value * 100}%`;
/** The panels fill a box that is one gap larger than the space they take. */
const styleOf = (rect: Rect): CSSProperties => ({
  left: `calc(${percent(rect.x)} + ${GAP / 2}px)`,
  top: `calc(${percent(rect.y)} + ${GAP / 2}px)`,
  width: `calc(${percent(rect.width)} - ${GAP}px)`,
  height: `calc(${percent(rect.height)} - ${GAP}px)`,
});

/** Puts the keyboard in a panel: its page, its composer, or its first field. */
function enter(id: string) {
  focus(id);
  const view = useWorkspace.getState().views[id];
  if (view?.kind === "app" || view?.kind === "web") return focusWebPage(id);
  document
    .querySelector(`[data-workspace-panel="${CSS.escape(id)}"]`)
    ?.querySelector<HTMLElement>("[contenteditable=true], textarea, input")
    ?.focus();
}

/** Up to six panels side by side: agents, apps and T3's pages. */
export function WorkspacePage() {
  const workspace = useWorkspace();
  const navigate = useNavigate();
  const isLeaving = useRef(false);
  const { views, layout, minimized, maximized } = workspace;
  const shown = idsOf(layout);
  const rects = rectsOf(layout);
  const focused = focusedOf(workspace);
  // The apps of the hub's group open from its button, so the bar does not list them again.
  const hasHub = useHasMessageBar();
  const shortcuts = useAppGroups()
    .groups.filter(({ id }) => !(hasHub && id === HUB_GROUP))
    .flatMap(({ apps }) =>
      apps.flatMap((app) => (app.kind === "app" && !app.isHidden ? [app.app] : [])),
    );

  const openFull = async (threadRef: ScopedThreadRef) => {
    isLeaving.current = true;
    await navigate({
      to: "/$environmentId/$threadId",
      params: buildThreadRouteParams(threadRef),
    });
  };

  // A thread chosen while the workspace is open, in the sidebar or by the assistant, joins it.
  useBlocker({
    enableBeforeUnload: false,
    shouldBlockFn: ({ next, action }) => {
      if (isLeaving.current || (action !== "PUSH" && action !== "REPLACE")) return false;
      const target = resolveThreadRouteTarget(
        next.params as Parameters<typeof resolveThreadRouteTarget>[0],
      );
      if (!target) return false;
      const id = open(
        target.kind === "server"
          ? { kind: "thread", ...target.threadRef }
          : { kind: "draft", draftId: target.draftId },
      );
      requestAnimationFrame(() => enter(id));
      return true;
    },
  });

  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (!event.altKey || !event.shiftKey || event.metaKey || event.ctrlKey || event.repeat) return;
    if (event.target instanceof Element && event.target.closest(".xterm")) return;
    const digit = Number(/^Digit([1-6])$/.exec(event.code)?.[1] ?? 0);
    const id = event.code === "KeyF" ? focused : shown[digit - 1];
    if (!id) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.code === "KeyF") return toggleMaximized(id);
    if (maximized !== null && maximized !== id) toggleMaximized(id);
    enter(id);
  });
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- while on screen, the workspace takes its shortcuts and the threads dragged onto it
  useEffect(() => {
    const listener = (event: KeyboardEvent) => onKey(event);
    window.addEventListener("keydown", listener, true);
    setThreadDropArea(threadDropArea);
    setWorkspaceOpen(true);
    return () => {
      window.removeEventListener("keydown", listener, true);
      setThreadDropArea(null);
      setWorkspaceOpen(false);
    };
  }, []);

  const attachStage = (element: HTMLDivElement | null) => {
    if (!element) return;
    setStage(element);
    const measure = () => setWorkspaceAspect(element.clientWidth / element.clientHeight);
    measure();
    const stop = observeResize([element], measure);
    return () => {
      stop();
      setStage(null);
    };
  };

  return (
    <SidebarInset
      {...workspaceAreaProps("workspace", 1)}
      className="h-dvh min-h-0 overflow-hidden overscroll-y-none"
    >
      <WorkspacePageHeader
        electron={isElectron}
        className="@container/top border-b"
        trailing={<WorkspaceStats />}
      >
        <h1 className="shrink-0 font-medium text-sm">Workspace</h1>
        <div className="flex min-w-0 flex-1 items-center gap-0.5 overflow-x-auto [scrollbar-width:none]">
          {shortcuts.map((app) => (
            <SharedTooltipTrigger
              key={app}
              side="bottom"
              label={`Mở ${APPS[app].name}`}
              render={
                <Button
                  size="sm"
                  variant="ghost"
                  className="shrink-0"
                  aria-label={`Mở ${APPS[app].name}`}
                  onClick={() => enter(openApp(app))}
                >
                  <AppIcon app={app} />
                  <span className="@max-[84rem]/top:sr-only">{APPS[app].name}</span>
                </Button>
              }
            />
          ))}
          {minimized.length > 0 ? (
            <nav
              aria-label="Panel đang thu nhỏ"
              className={cn("flex shrink-0 gap-0.5", shortcuts.length > 0 && "ms-1 border-s ps-1")}
            >
              {minimized.map((id) => {
                const view = views[id];
                return view ? <MinimizedPanel key={id} id={id} view={view} /> : null;
              })}
            </nav>
          ) : null}
        </div>
        <span className="shrink-0 text-muted-foreground text-xs tabular-nums @max-[30rem]/top:hidden">
          {shown.length}/{MAX_PANELS} panel
        </span>
        <Menu>
          <MenuTrigger
            disabled={shown.length < 2}
            render={<Button size="sm" variant="ghost" aria-label="Sắp xếp panel" />}
          >
            <LayoutGridIcon />
            <span className="@max-[36rem]/top:sr-only">Sắp xếp</span>
          </MenuTrigger>
          <MenuPopup align="end">
            {(["grid", "columns", "main"] as const).map((template) => (
              <MenuItem key={template} onClick={() => arrangeAll(template)}>
                {TEMPLATE_NAMES[template]}
              </MenuItem>
            ))}
          </MenuPopup>
        </Menu>
        <Button size="sm" variant="outline" onClick={() => add({ kind: "empty" })}>
          <PlusIcon />
          <span className="@max-[36rem]/top:sr-only">Thêm panel</span>
        </Button>
      </WorkspacePageHeader>
      <div className="relative min-h-0 flex-1 p-1">
        <div ref={attachStage} data-workspace-stage className="relative size-full">
          {layout === null ? (
            <div className="absolute inset-0 flex flex-col pt-12">
              <div className="mx-auto w-full max-w-3xl px-5.5 pb-2">
                <h2 className="font-medium text-lg">Chọn việc đầu tiên</h2>
                <p className="text-muted-foreground text-sm">
                  Mở tối đa 6 panel cùng lúc. Bấm hoặc kéo một thread từ sidebar vào đây cũng được.
                </p>
              </div>
              <Launcher autoFocus onNewThread={() => {}} onChoose={(view: View) => open(view)} />
            </div>
          ) : null}
          {/* A fixed order: a panel that moves in the document loses its scroll and focus. */}
          {shown.toSorted().map((id) => {
            const view = views[id];
            const rect = maximized === id ? WHOLE : rects.get(id);
            if (!view || !rect) return null;
            return (
              <WorkspacePanel
                key={id}
                id={id}
                view={view}
                style={styleOf(rect)}
                place={[rect.x, rect.y, rect.width, rect.height, maximized].join()}
                isHidden={maximized !== null && maximized !== id}
                isFocused={focused === id}
                isMaximized={maximized === id}
                isAlone={shown.length === 1}
                onOpenFull={(threadRef) => void openFull(threadRef)}
              />
            );
          })}
          {maximized === null
            ? dividersOf(layout).map((divider) => (
                <DividerHandle
                  key={`${divider.path.join(".")}:${divider.index}`}
                  divider={divider}
                  gap={GAP}
                  smallest={SMALLEST}
                  getRoom={stageRect}
                  getLayout={() => useWorkspace.getState().layout}
                  onChange={setLayout}
                  onBusyChange={setPointerBusy}
                />
              ))
            : null}
        </div>
      </div>
      <DropPreview />
    </SidebarInset>
  );
}

function MinimizedPanel({ id, view }: { readonly id: string; readonly view: View }) {
  const { title, icon, presence } = usePanelInfo(id, view);
  const state = PRESENCE_TEXT[presence];
  return (
    <Button
      size="sm"
      variant="ghost"
      className="max-w-48 shrink-0"
      aria-label={`Mở lại ${title}`}
      onClick={() => {
        restore(id);
        requestAnimationFrame(() => enter(id));
      }}
    >
      {icon}
      <span className="min-w-0 truncate" dir="auto">
        {title}
      </span>
      {state ? (
        <span
          className={cn("shrink-0 text-xs", presence === "attention" && "text-warning-foreground")}
        >
          {state}
        </span>
      ) : null}
    </Button>
  );
}

/** Above the web pages, which cover the panels they belong to. */
function DropPreview() {
  const { rect, isSwap } = useDropPreview();
  const room = rect && stageRect();
  if (!rect || !room) return null;
  return createPortal(
    <div
      aria-hidden
      className="pointer-events-none fixed z-[45] flex items-center justify-center rounded-lg border-2 border-primary bg-primary/20 transition-[left,top,width,height] duration-100 ease-out motion-reduce:transition-none"
      style={{
        left: room.x + rect.x * room.width + GAP / 2,
        top: room.y + rect.y * room.height + GAP / 2,
        width: rect.width * room.width - GAP,
        height: rect.height * room.height - GAP,
      }}
    >
      {isSwap ? (
        <span className="rounded-md bg-primary px-2 py-1 font-medium text-primary-foreground text-xs">
          Đổi chỗ
        </span>
      ) : null}
    </div>,
    document.body,
  );
}
