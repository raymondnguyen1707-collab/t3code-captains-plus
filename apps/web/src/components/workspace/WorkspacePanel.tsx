/* oxlint-disable t3code/no-untranslated-copy -- This page belongs to a personal fork and is Vietnamese by design. */
import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import type { ScopedThreadRef } from "@t3tools/contracts";
import {
  ArrowLeftIcon,
  BellIcon,
  BellOffIcon,
  EllipsisIcon,
  ExternalLinkIcon,
  Maximize2Icon,
  Minimize2Icon,
  MinusIcon,
  RotateCwIcon,
  SquareArrowOutUpRightIcon,
  UnplugIcon,
  XIcon,
} from "lucide-react";
import { type CSSProperties, lazy, type ReactNode, Suspense, useEffect } from "react";
import { useShallow } from "zustand/react/shallow";

import { BrowserSurfaceSlot } from "~/browser/BrowserSurfaceSlot";
import { previewBridge } from "~/components/preview/previewBridge";
import { isElectron } from "~/env";
import { cn } from "~/lib/utils";
import { useQuietThreadShell } from "../../state/entities";
import { useLastVisited } from "../captains/CaptainSidebar";
import { type CaptainPresence, threadPresence } from "../captains/captains.logic";
import { useChosenLooks } from "../captains/sidebarOptions";
import { ThreadBot } from "../captains/ThreadBot";
import { Button } from "../ui/button";
import {
  Menu,
  MenuGroup,
  MenuGroupLabel,
  MenuItem,
  MenuPopup,
  MenuSeparator,
  MenuShortcut,
  MenuTrigger,
} from "../ui/menu";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import { Spinner } from "../ui/spinner";
import { startPanelDrag } from "./drag";
import { Launcher } from "./Launcher";
import { useAgentHandOver } from "./useAgentHandOver";
import { ViewIcon } from "./ViewIcon";
import { WorkspaceChat } from "./WorkspaceChat";
import { MESSAGE_APPS, type MessageAppId } from "./messages.logic";
import { toggleMuted, useMuted } from "./messagesStore";
import { APPS, PAGES, startUrlOf, type View } from "./workspace.logic";
import {
  add,
  close,
  focus,
  minimize,
  open,
  show,
  tabIdOf,
  toggleMaximized,
  useTabs,
  useWorkspace,
  wake,
} from "./workspaceStore";

const PAGE_VIEWS = {
  observatory: lazy(() =>
    import("../observatory/ObservatoryPage").then((module) => ({
      default: module.ObservatoryPage,
    })),
  ),
  calendar: lazy(() =>
    import("../calendar/CalendarPage").then((module) => ({ default: module.CalendarPage })),
  ),
  news: lazy(() => import("../news/NewsPage").then((module) => ({ default: module.NewsPage }))),
  brain: lazy(() => import("../brain/BrainPage").then((module) => ({ default: module.BrainPage }))),
};

const isWeb = (view: View) => startUrlOf(view) !== null;
export const PRESENCE_TEXT: Readonly<Partial<Record<CaptainPresence, string>>> = {
  attention: "Cần anh",
  working: "Đang chạy",
  unread: "Mới xong",
};

/** The name and state of a panel, for its header and for the bar of minimized panels. */
export function usePanelInfo(id: string, view: View) {
  const threadRef =
    view.kind === "thread" ? scopeThreadRef(view.environmentId, view.threadId) : null;
  const thread = useQuietThreadShell(threadRef);
  const lastVisited = useLastVisited();
  const { looks } = useChosenLooks();
  const tab = useTabs((tabs) => tabs[id]);
  const presence = thread ? threadPresence(thread, lastVisited(thread)) : "idle";
  const page = tab && tab.navStatus.kind !== "Idle" ? tab.navStatus : null;
  const title = ((): string => {
    switch (view.kind) {
      case "empty":
        return "Panel mới";
      case "app":
        return APPS[view.app].name;
      case "messages":
        return MESSAGE_APPS[view.app].name;
      case "web":
        return (page && page.title) || new URL(view.url).host;
      case "page":
        return PAGES[view.page];
      case "thread":
        return thread?.title ?? "Thread";
      case "draft":
        return "Thread mới";
    }
  })();
  return {
    title,
    presence,
    tab,
    threadRef,
    isLoading: page?.kind === "Loading",
    icon: thread ? (
      <ThreadBot
        thread={thread}
        chosen={looks[thread.id]}
        presence={presence}
        moves={presence === "working" || presence === "attention"}
        className="size-5 shrink-0"
      />
    ) : (
      <ViewIcon view={view} />
    ),
  };
}

function HeaderButton(props: {
  readonly label: string;
  readonly className?: string;
  readonly disabled?: boolean;
  readonly onClick: () => void;
  readonly children: ReactNode;
}) {
  return (
    <SharedTooltipTrigger
      side="bottom"
      label={props.label}
      render={
        <Button
          variant="ghost-muted"
          size="icon-xs"
          aria-label={props.label}
          disabled={props.disabled}
          className={props.className}
          onClick={props.onClick}
        >
          {props.children}
        </Button>
      }
    />
  );
}

export function WorkspacePanel(props: {
  readonly id: string;
  readonly view: View;
  readonly style: CSSProperties;
  /** Changes whenever the panel moves, so that its web page follows. */
  readonly place: string;
  readonly isHidden: boolean;
  readonly isFocused: boolean;
  readonly isMaximized: boolean;
  readonly isAlone: boolean;
  readonly onOpenFull: (threadRef: ScopedThreadRef) => void;
}) {
  const { id, view, isFocused, isMaximized } = props;
  const { title, presence, tab, threadRef, isLoading, icon } = usePanelInfo(id, view);
  const state = PRESENCE_TEXT[presence];
  return (
    <section
      data-workspace-panel={id}
      data-workspace-focused={isFocused ? "" : undefined}
      aria-label={title}
      inert={props.isHidden}
      style={props.style}
      onPointerDownCapture={() => focus(id)}
      onFocusCapture={() => focus(id)}
      className={cn(
        "@container/panel absolute flex min-h-0 min-w-0 flex-col overflow-hidden rounded-lg border bg-background",
        isFocused && !props.isAlone && "border-foreground/30",
        presence === "attention" && "border-warning",
        props.isHidden && "invisible",
      )}
    >
      <header
        className={cn(
          "flex h-9 shrink-0 touch-none select-none items-center gap-1 border-b pr-1 pl-2.5",
          !isMaximized && "cursor-grab",
          isFocused && !props.isAlone && "bg-muted/50",
        )}
        onPointerDown={(event) => {
          if (isMaximized || (event.target as Element).closest("button, a, [role=menu]")) return;
          startPanelDrag(event.nativeEvent, id);
        }}
        onDoubleClick={(event) => {
          if (!(event.target as Element).closest("button, a")) toggleMaximized(id);
        }}
      >
        {isLoading ? <Spinner size="sm" /> : icon}
        <h2 className="min-w-0 flex-1 truncate pl-1 font-medium text-xs" dir="auto">
          {title}
        </h2>
        {state ? (
          <span
            className={cn(
              "shrink-0 px-1 text-xs @max-[16rem]/panel:hidden",
              presence === "attention" ? "text-warning-foreground" : "text-muted-foreground",
            )}
          >
            {state}
          </span>
        ) : null}
        {isWeb(view) && isElectron ? (
          <>
            <HeaderButton
              label="Trang trước"
              className="@max-[18rem]/panel:hidden"
              disabled={!tab?.canGoBack}
              onClick={() => void previewBridge?.goBack(tabIdOf(id))}
            >
              <ArrowLeftIcon />
            </HeaderButton>
            <HeaderButton
              label="Tải lại"
              className="@max-[18rem]/panel:hidden"
              onClick={() => void previewBridge?.refresh(tabIdOf(id))}
            >
              <RotateCwIcon />
            </HeaderButton>
          </>
        ) : null}
        {threadRef ? (
          <HeaderButton
            label="Mở trang thread đầy đủ"
            className="@max-[18rem]/panel:hidden"
            onClick={() => props.onOpenFull(threadRef)}
          >
            <SquareArrowOutUpRightIcon />
          </HeaderButton>
        ) : null}
        <PanelMenu
          id={id}
          view={view}
          title={title}
          threadRef={threadRef}
          url={tab && tab.navStatus.kind !== "Idle" ? tab.navStatus.url : null}
          onOpenFull={props.onOpenFull}
        />
        <HeaderButton
          label="Thu nhỏ"
          className="@max-[14rem]/panel:hidden"
          onClick={() => minimize(id)}
        >
          <MinusIcon />
        </HeaderButton>
        <HeaderButton
          label={isMaximized ? "Về lại vị trí" : "Phóng to"}
          onClick={() => toggleMaximized(id)}
        >
          {isMaximized ? <Minimize2Icon /> : <Maximize2Icon />}
        </HeaderButton>
        <HeaderButton
          label={view.kind === "messages" ? "Đóng, vẫn nhận tin" : "Đóng"}
          onClick={() => (view.kind === "messages" ? minimize(id) : close(id))}
        >
          <XIcon />
        </HeaderButton>
      </header>
      <PanelBody {...props} />
    </section>
  );
}

function PanelBody(props: Parameters<typeof WorkspacePanel>[0]) {
  const { id, view } = props;
  switch (view.kind) {
    case "empty":
      return (
        <Launcher
          autoFocus={props.isFocused}
          onNewThread={() => focus(id)}
          // A message app has one panel: two would notify twice.
          onChoose={(chosen) => (chosen.kind === "messages" ? open(chosen) : show(id, chosen))}
        />
      );
    case "app":
    case "web":
      return <WebBody id={id} url={view.url} place={props.place} isHidden={props.isHidden} />;
    case "messages":
      return (
        <WebBody
          id={id}
          url={MESSAGE_APPS[view.app].url}
          place={props.place}
          isHidden={props.isHidden}
        />
      );
    case "page": {
      const Page = PAGE_VIEWS[view.page];
      return (
        // These pages are made for the whole window: here they fill the panel, and their
        // header neither moves the window nor makes room for its buttons.
        <div className="flex min-h-0 flex-1 flex-col [&_.drag-region]:[-webkit-app-region:no-drag] [&>main]:h-auto! [&>main]:min-h-0 [&>main>header]:px-3! [&>main>header>h1]:hidden">
          <Suspense fallback={null}>
            <Page />
          </Suspense>
        </div>
      );
    }
    case "thread":
    case "draft":
      return <WorkspaceChat panelId={id} view={view} onOpenFull={props.onOpenFull} />;
  }
}

function WebBody(props: {
  readonly id: string;
  readonly url: string;
  readonly place: string;
  readonly isHidden: boolean;
}) {
  const { id, isHidden } = props;
  const failure = useTabs((tabs) => {
    const status = tabs[id]?.navStatus;
    return status?.kind === "LoadFailed" ? status.url : null;
  });
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- starts the page the first time its panel is on screen
  useEffect(() => {
    if (!isHidden) wake(id);
  }, [id, isHidden]);
  if (!isElectron)
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 p-4 text-center">
        <p className="text-muted-foreground text-sm">Panel web chỉ chạy trong app T3 trên máy.</p>
        <Button
          size="sm"
          variant="outline"
          render={<a href={props.url} target="_blank" rel="noreferrer" />}
        >
          Mở trong tab mới
        </Button>
      </div>
    );
  return (
    <div className="relative flex min-h-0 flex-1">
      <BrowserSurfaceSlot
        tabId={tabIdOf(id)}
        visible={!isHidden && failure === null}
        cornerRadius={7}
        layoutVersion={props.place}
        className="min-h-0 flex-1"
      />
      {failure !== null ? (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-4 text-center">
          <p className="max-w-full truncate text-muted-foreground text-sm">
            Không tải được {URL.canParse(failure) ? new URL(failure).host : failure}.
          </p>
          <Button
            size="sm"
            variant="outline"
            onClick={() => void previewBridge?.navigate(tabIdOf(id), failure)}
          >
            Thử lại
          </Button>
        </div>
      ) : null}
    </div>
  );
}

function PanelMenu(props: {
  readonly id: string;
  readonly view: View;
  readonly title: string;
  readonly threadRef: ScopedThreadRef | null;
  readonly url: string | null;
  readonly onOpenFull: (threadRef: ScopedThreadRef) => void;
}) {
  const { id, view, threadRef } = props;
  const url = props.url ?? startUrlOf(view);
  const beside = (side: "right" | "bottom") => add({ kind: "empty" }, { kind: "beside", id, side });
  return (
    <Menu>
      <MenuTrigger
        render={
          <Button variant="ghost-muted" size="icon-xs" aria-label={`Tuỳ chọn cho ${props.title}`} />
        }
      >
        <EllipsisIcon />
      </MenuTrigger>
      <MenuPopup align="end">
        {isWeb(view) && view.kind !== "messages" && url !== null ? (
          <HandOverItems page={{ title: props.title, url }} />
        ) : null}
        {isWeb(view) && isElectron ? (
          <>
            <MenuItem closeOnClick={false} onClick={() => void previewBridge?.zoomOut(tabIdOf(id))}>
              Chữ nhỏ hơn
            </MenuItem>
            <MenuItem closeOnClick={false} onClick={() => void previewBridge?.zoomIn(tabIdOf(id))}>
              Chữ lớn hơn
            </MenuItem>
            <MenuItem
              onClick={() => {
                if (url !== null) window.desktopBridge?.openExternal(url);
              }}
            >
              <ExternalLinkIcon />
              Mở bằng trình duyệt
            </MenuItem>
            <MenuSeparator />
          </>
        ) : null}
        {threadRef ? (
          <>
            <MenuItem onClick={() => props.onOpenFull(threadRef)}>
              <SquareArrowOutUpRightIcon />
              Mở trang thread đầy đủ
            </MenuItem>
            <MenuSeparator />
          </>
        ) : null}
        <MenuItem onClick={() => beside("right")}>Chia sang phải</MenuItem>
        <MenuItem onClick={() => beside("bottom")}>Chia xuống dưới</MenuItem>
        {view.kind === "messages" ? (
          <MessageItems id={id} app={view.app} />
        ) : view.kind === "empty" ? null : (
          <MenuItem onClick={() => show(id, { kind: "empty" })}>Đổi nội dung</MenuItem>
        )}
        <MenuSeparator />
        <MenuItem onClick={() => minimize(id)}>Thu nhỏ</MenuItem>
        <MenuItem onClick={() => toggleMaximized(id)}>
          Phóng to
          <MenuShortcut>⌥⇧F</MenuShortcut>
        </MenuItem>
      </MenuPopup>
    </Menu>
  );
}

function MessageItems({ id, app }: { readonly id: string; readonly app: MessageAppId }) {
  const isMuted = useMuted((muted) => muted.includes(app));
  return (
    <>
      <MenuSeparator />
      <MenuItem onClick={() => toggleMuted(app)}>
        {isMuted ? <BellIcon /> : <BellOffIcon />}
        {isMuted ? "Bật thông báo" : "Tắt thông báo"}
      </MenuItem>
      <MenuItem onClick={() => close(id)}>
        <UnplugIcon />
        Ngừng nhận tin
      </MenuItem>
    </>
  );
}

/** Sends the page to an agent: one with a panel here, or a new one. */
function HandOverItems({
  page,
}: {
  readonly page: { readonly title: string; readonly url: string };
}) {
  const { toThread, toNewThread } = useAgentHandOver();
  const threads = useWorkspace(
    useShallow((state) => Object.values(state.views).filter((view) => view.kind === "thread")),
  );
  return (
    <>
      <MenuGroup>
        <MenuGroupLabel>Giao trang này cho agent</MenuGroupLabel>
        {threads.map((view) => (
          <HandOverItem
            key={view.threadId}
            threadRef={scopeThreadRef(view.environmentId, view.threadId)}
            onChoose={(threadRef) => void toThread(threadRef, page)}
          />
        ))}
        <MenuItem disabled={toNewThread === null} onClick={() => void toNewThread?.(page)}>
          Thread mới
        </MenuItem>
      </MenuGroup>
      <MenuSeparator />
    </>
  );
}

function HandOverItem(props: {
  readonly threadRef: ScopedThreadRef;
  readonly onChoose: (threadRef: ScopedThreadRef) => void;
}) {
  const thread = useQuietThreadShell(props.threadRef);
  return thread ? (
    <MenuItem onClick={() => props.onChoose(props.threadRef)}>
      <span className="max-w-64 truncate">{thread.title}</span>
    </MenuItem>
  ) : null;
}
