/* oxlint-disable t3code/no-untranslated-copy -- This page belongs to a personal fork and is Vietnamese by design. */
import {
  BellIcon,
  BellOffIcon,
  EllipsisIcon,
  ExternalLinkIcon,
  InboxIcon,
  RotateCwIcon,
  UnplugIcon,
  XIcon,
} from "lucide-react";
import { type PointerEvent as ReactPointerEvent, type ReactNode, useEffect, useState } from "react";

import { BrowserSurfaceSlot } from "~/browser/BrowserSurfaceSlot";
import { previewBridge } from "~/components/preview/previewBridge";
import { isElectron } from "~/env";
import { cn } from "~/lib/utils";
import { Button } from "../ui/button";
import { Menu, MenuItem, MenuPopup, MenuSeparator, MenuTrigger } from "../ui/menu";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import { Toggle } from "../ui/toggle";
import { AddApps } from "./AddApps";
import { useAppGroups } from "./appGroupsStore";
import { useUnread } from "./inboxStore";
import { badge, MessageInbox } from "./MessageInbox";
import {
  CHAT_SIZE,
  INBOX_SIZE,
  MESSAGE_APPS,
  type MessageAppId,
  messagePanelId,
  sizeWithin,
} from "./messages.logic";
import {
  disconnect,
  hideMessages,
  setSize,
  showInbox,
  showMessages,
  toggleMuted,
  useMessageWindow,
  useMuted,
  useSize,
} from "./messagesStore";
import { useAppsElsewhere } from "./messagesSync";
import { MessageIcon } from "./ViewIcon";
import { focusWebPage } from "./WorkspaceWebHost";
import { setPointerBusy, tabIdOf, useTabs } from "./workspaceStore";

/** The space around the window, in pixels: the same as around the thread details card. */
const GAP = 12;
const roomFor = () => {
  const topBar = Number.parseFloat(
    getComputedStyle(document.documentElement).getPropertyValue("--workspace-topbar-height"),
  );
  return {
    width: window.innerWidth - 2 * GAP,
    height: window.innerHeight - (topBar || 52) - 2 * GAP,
  };
};
/** Follows the size of T3's own window. */
function useRoom() {
  const [room, setRoom] = useState(roomFor);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- the browser reports the window's size through an event
  useEffect(() => {
    const measure = () => setRoom(roomFor());
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, []);
  return room;
}

/**
 * The popup of every message app, over whatever is on screen: first what came in, then the chat of
 * one app to answer in. Closing it leaves the pages running.
 */
export function MessagesWindow() {
  const isOpen = useMessageWindow((state) => state.isOpen);
  return isElectron && isOpen ? <OpenWindow /> : null;
}

function OpenWindow() {
  const app = useMessageWindow((state) => state.app);
  const room = useRoom();
  const dragged = useSize((state) => state.size);
  const size = sizeWithin(app === null ? INBOX_SIZE : (dragged ?? CHAT_SIZE), room);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- toasts hang in the same corner, in another part of the document, and move aside
  useEffect(() => {
    const { style } = document.documentElement;
    style.setProperty("--messages-window-width", `${size.width}px`);
    return () => void style.removeProperty("--messages-window-width");
  }, [size.width]);
  return (
    <section
      aria-label="Tin nhắn"
      onKeyDown={(event) => {
        if (event.key === "Escape") hideMessages();
      }}
      // Under the page itself, which is drawn over it, and over the panels of T3.
      // It hangs under the top bar, whose button opens and closes it.
      className="fixed top-[calc(var(--workspace-controls-top)+var(--workspace-topbar-height)+0.75rem)] right-3 z-31"
      style={size}
    >
      <div className="dropdown-glass flex size-full flex-col overflow-hidden rounded-2xl shadow-2xl">
        <header className="flex h-11 shrink-0 items-center gap-1 border-b px-2">
          <Tabs shown={app} />
          {app === null ? null : <AppMenu app={app} />}
          <Button
            variant="ghost-muted"
            size="icon-xs"
            aria-label="Đóng, vẫn nhận tin"
            onClick={hideMessages}
          >
            <XIcon />
          </Button>
        </header>
        {app === null ? <MessageInbox /> : <ChatPage key={app} app={app} />}
      </div>
      {app === null
        ? null
        : (["x", "y", "both"] as const).map((edge) => <SizeHandle key={edge} edge={edge} />)}
    </section>
  );
}

/** What came in, each app, and the "+" that adds one. */
function Tabs({ shown }: { readonly shown: MessageAppId | null }) {
  const { groups } = useAppGroups();
  const { connected, counts, byApp, total } = useUnread();
  const elsewhere = useAppsElsewhere();
  const apps = groups.flatMap((group) =>
    group.apps.flatMap((entry) =>
      entry.kind === "messages" && (!entry.isHidden || connected.includes(entry.app))
        ? [entry.app]
        : [],
    ),
  );
  return (
    <nav
      aria-label="App nhắn tin"
      className="flex min-w-0 flex-1 items-center gap-0.5 self-stretch overflow-x-auto"
    >
      <Tab
        label={total > 0 ? `Tin mới, ${total} chưa đọc` : "Tin mới"}
        isShown={shown === null}
        onShow={showInbox}
      >
        <InboxIcon className="size-4" />
      </Tab>
      {apps.map((app) => {
        const { name } = MESSAGE_APPS[app];
        const unread = byApp.get(app) ?? 0;
        const isNew = counts[app]?.isNew === true;
        const news = unread > 0 ? `${unread} chưa đọc` : isNew ? "có tin mới" : null;
        const label = !connected.includes(app)
          ? `Nối ${name}`
          : elsewhere[app] === undefined
            ? [name, news].filter(Boolean).join(", ")
            : `${name} · đang ở cửa sổ khác, bấm để chuyển về đây`;
        return (
          <Tab key={app} label={label} isShown={shown === app} onShow={() => showMessages(app)}>
            <MessageIcon
              app={app}
              className={cn(!connected.includes(app) && "opacity-50 grayscale")}
            />
            {news ? (
              <span
                aria-hidden
                className={cn(
                  "absolute rounded-full bg-destructive text-white",
                  unread > 0
                    ? "-top-1 left-3.5 min-w-4 px-1 text-center font-medium text-3xs leading-4 tabular-nums"
                    : "top-0.5 right-0.5 size-2",
                )}
              >
                {unread > 0 ? badge(unread) : null}
              </span>
            ) : null}
          </Tab>
        );
      })}
      <AddApps
        category="Messaging"
        trigger={<Button size="icon-sm" variant="ghost" aria-label="Thêm app nhắn tin" />}
      />
    </nav>
  );
}

function Tab(props: {
  readonly label: string;
  readonly isShown: boolean;
  readonly onShow: () => void;
  readonly children: ReactNode;
}) {
  return (
    <SharedTooltipTrigger
      side="bottom"
      label={props.label}
      render={<span className="flex shrink-0" />}
    >
      <Toggle
        variant="ghost"
        size="sm"
        className="relative shrink-0"
        aria-label={props.label}
        pressed={props.isShown}
        onPressedChange={props.onShow}
      >
        {props.children}
      </Toggle>
    </SharedTooltipTrigger>
  );
}

function AppMenu({ app }: { readonly app: MessageAppId }) {
  const { name, url } = MESSAGE_APPS[app];
  const isMuted = useMuted((muted) => muted.includes(app));
  const reload = () => void previewBridge?.navigate(tabIdOf(messagePanelId(app)), url);
  return (
    <Menu>
      <MenuTrigger
        render={<Button variant="ghost-muted" size="icon-xs" aria-label={`Tuỳ chọn cho ${name}`} />}
      >
        <EllipsisIcon />
      </MenuTrigger>
      <MenuPopup align="end">
        <MenuItem onClick={reload}>
          <RotateCwIcon />
          Tải lại
        </MenuItem>
        <MenuItem onClick={() => void window.desktopBridge?.openExternal(url)}>
          <ExternalLinkIcon />
          Mở bằng trình duyệt
        </MenuItem>
        <MenuSeparator />
        <MenuItem onClick={() => toggleMuted(app)}>
          {isMuted ? <BellIcon /> : <BellOffIcon />}
          {isMuted ? "Bật thông báo" : "Tắt thông báo"}
        </MenuItem>
        <MenuItem onClick={() => disconnect(app)}>
          <UnplugIcon />
          Ngừng nhận tin
        </MenuItem>
      </MenuPopup>
    </Menu>
  );
}

/** The app's own page: its conversations, and where the user writes. */
function ChatPage({ app }: { readonly app: MessageAppId }) {
  const { name, url } = MESSAGE_APPS[app];
  const panelId = messagePanelId(app);
  const hasFailed = useTabs((tabs) => tabs[panelId]?.navStatus.kind === "LoadFailed");
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- the page is outside React's tree of this window, and takes the keyboard so that the user can type at once
  useEffect(() => focusWebPage(panelId), [panelId]);
  return (
    <div className="relative flex min-h-0 flex-1">
      <BrowserSurfaceSlot
        tabId={tabIdOf(panelId)}
        visible={!hasFailed}
        cornerRadius={15}
        className="min-h-0 flex-1"
      />
      {hasFailed ? (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-4 text-center">
          <p className="text-muted-foreground text-sm">Không tải được {name}.</p>
          <Button
            size="sm"
            variant="outline"
            onClick={() => void previewBridge?.navigate(tabIdOf(panelId), url)}
          >
            Thử lại
          </Button>
        </div>
      ) : null}
    </div>
  );
}

const EDGES = {
  x: "inset-y-0 -left-2 w-2 cursor-ew-resize",
  y: "inset-x-0 -bottom-2 h-2 cursor-ns-resize",
  both: "-bottom-2 -left-2 size-4 cursor-nesw-resize",
};
/** An edge to drag. It lies outside the window, because the page is drawn over the inside. */
function SizeHandle({ edge }: { readonly edge: keyof typeof EDGES }) {
  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.parentElement?.getBoundingClientRect();
    if (event.button !== 0 || !box) return;
    event.preventDefault();
    const handle: HTMLElement = event.currentTarget;
    const { clientX, clientY } = event;
    handle.setPointerCapture(event.pointerId);
    // The page would take the pointer when it gets there first.
    setPointerBusy(true);
    const listeners = new AbortController();
    const { signal } = listeners;
    handle.addEventListener(
      "pointermove",
      (move) =>
        setSize(
          sizeWithin(
            {
              width: box.width + (edge === "y" ? 0 : clientX - move.clientX),
              height: box.height + (edge === "x" ? 0 : move.clientY - clientY),
            },
            roomFor(),
          ),
        ),
      { signal },
    );
    handle.addEventListener(
      "lostpointercapture",
      () => {
        listeners.abort();
        setPointerBusy(false);
      },
      { signal },
    );
  };
  return (
    <div
      aria-hidden
      onPointerDown={onPointerDown}
      onDoubleClick={() => setSize(null)}
      className={`absolute touch-none ${EDGES[edge]}`}
    />
  );
}
