/* oxlint-disable t3code/no-untranslated-copy -- This page belongs to a personal fork and is Vietnamese by design. */
import {
  BellIcon,
  BellOffIcon,
  EllipsisIcon,
  ExternalLinkIcon,
  RotateCwIcon,
  UnplugIcon,
  XIcon,
} from "lucide-react";
import { type PointerEvent as ReactPointerEvent, useEffect, useState } from "react";

import { BrowserSurfaceSlot } from "~/browser/BrowserSurfaceSlot";
import { previewBridge } from "~/components/preview/previewBridge";
import { isElectron } from "~/env";
import { Button } from "../ui/button";
import { Menu, MenuItem, MenuPopup, MenuSeparator, MenuTrigger } from "../ui/menu";
import {
  DEFAULT_SIZES,
  MESSAGE_APPS,
  type MessageAppId,
  messagePanelId,
  sizeWithin,
} from "./messages.logic";
import {
  disconnect,
  hideMessages,
  setSize,
  toggleMuted,
  useMessageWindow,
  useMuted,
  useSizes,
} from "./messagesStore";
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

/** A message app over whatever is on screen. Closing it leaves its page running. */
export function MessagesWindow() {
  const app = useMessageWindow((state) => state.app);
  return isElectron && app !== null ? <OpenWindow key={app} app={app} /> : null;
}

function OpenWindow({ app }: { readonly app: MessageAppId }) {
  const { name, url } = MESSAGE_APPS[app];
  const panelId = messagePanelId(app);
  const isMuted = useMuted((muted) => muted.includes(app));
  const hasFailed = useTabs((tabs) => tabs[panelId]?.navStatus.kind === "LoadFailed");
  const reload = () => void previewBridge?.navigate(tabIdOf(panelId), url);
  const room = useRoom();
  const wanted = useSizes((sizes) => sizes[app]) ?? DEFAULT_SIZES[app];
  const size = sizeWithin(wanted, room);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- the page is outside React's tree of this window, and takes the keyboard so that the user can type at once
  useEffect(() => focusWebPage(panelId), [panelId]);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- toasts hang in the same corner, in another part of the document, and move aside
  useEffect(() => {
    const { style } = document.documentElement;
    style.setProperty("--messages-window-width", `${size.width}px`);
    return () => void style.removeProperty("--messages-window-width");
  }, [size.width]);
  return (
    <section
      aria-label={`Tin nhắn ${name}`}
      onKeyDown={(event) => {
        if (event.key === "Escape") hideMessages();
      }}
      // Under the page itself, which is drawn over it, and over the panels of T3.
      // It hangs under the top bar, whose icons switch between the apps.
      className="fixed top-[calc(var(--workspace-controls-top)+var(--workspace-topbar-height)+0.75rem)] right-3 z-31"
      style={size}
    >
      <div className="dropdown-glass flex size-full flex-col overflow-hidden rounded-2xl shadow-2xl">
        <header className="flex h-10 shrink-0 items-center gap-2 border-b px-3">
          <MessageIcon app={app} />
          <h2 className="min-w-0 flex-1 truncate font-medium text-sm">{name}</h2>
          <Menu>
            <MenuTrigger
              render={
                <Button variant="ghost-muted" size="icon-xs" aria-label={`Tuỳ chọn cho ${name}`} />
              }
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
          <Button
            variant="ghost-muted"
            size="icon-xs"
            aria-label="Đóng, vẫn nhận tin"
            onClick={hideMessages}
          >
            <XIcon />
          </Button>
        </header>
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
              <Button size="sm" variant="outline" onClick={reload}>
                Thử lại
              </Button>
            </div>
          ) : null}
        </div>
      </div>
      {(["x", "y", "both"] as const).map((edge) => (
        <SizeHandle key={edge} app={app} edge={edge} />
      ))}
    </section>
  );
}

const EDGES = {
  x: "inset-y-0 -left-2 w-2 cursor-ew-resize",
  y: "inset-x-0 -bottom-2 h-2 cursor-ns-resize",
  both: "-bottom-2 -left-2 size-4 cursor-nesw-resize",
};
/** An edge to drag. It lies outside the window, because the page is drawn over the inside. */
function SizeHandle(props: { readonly app: MessageAppId; readonly edge: keyof typeof EDGES }) {
  const { app, edge } = props;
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
          app,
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
      onDoubleClick={() => setSize(app, null)}
      className={`absolute touch-none ${EDGES[edge]}`}
    />
  );
}
