/* oxlint-disable t3code/no-untranslated-copy -- This page belongs to a personal fork and is Vietnamese by design. */
import { useAtomValue } from "@effect/atom-react";
import {
  ArrowLeftIcon,
  BellIcon,
  BellOffIcon,
  EllipsisIcon,
  ExternalLinkIcon,
  PencilIcon,
  PlusIcon,
  RotateCwIcon,
  Trash2Icon,
  UnplugIcon,
  XIcon,
} from "lucide-react";
import {
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  useEffect,
  useRef,
  useState,
} from "react";

import { BrowserSurfaceSlot } from "~/browser/BrowserSurfaceSlot";
import { previewBridge } from "~/components/preview/previewBridge";
import { isElectron } from "~/env";
import { readLocalApi } from "~/localApi";
import { cn } from "~/lib/utils";
import { primaryEnvironmentIdAtom } from "~/state/primaryEnvironment";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Menu, MenuItem, MenuPopup, MenuSeparator, MenuTrigger } from "../ui/menu";
import { toastManager } from "../ui/toast";
import { HubSidebar, STATUS, useAccountStatus, useHubAccounts } from "./HubSidebar";
import type { InboxView } from "./inbox.logic";
import { MessageInbox } from "./MessageInbox";
import {
  type AccountId,
  accountLabel,
  accountName,
  accountProfile,
  appOf,
  HUB_SIZE,
  MESSAGE_APPS,
  messagePanelId,
  sizeWithin,
} from "./messages.logic";
import {
  addAccount,
  disconnect,
  hideMessages,
  removeAccount,
  renameAccount,
  setSize,
  showInbox,
  showMessages,
  toggleMuted,
  useAccounts,
  useConnected,
  useMessageWindow,
  useMuted,
  useSize,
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
export function useRoom() {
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
 * The social hub: one large popup over whatever is on screen, with every account on the left and, on
 * the right, what came in or the real page of one account. Closing it leaves the pages running.
 */
export function MessagesWindow() {
  const isOpen = useMessageWindow((state) => state.isOpen);
  return isElectron && isOpen ? <OpenWindow /> : null;
}

const isTyping = (target: EventTarget) =>
  target instanceof HTMLElement && target.closest("input, textarea, [contenteditable]") !== null;

function OpenWindow() {
  const shown = useMessageWindow((state) => state.app);
  const room = useRoom();
  const dragged = useSize((state) => state.size);
  const size = sizeWithin(dragged ?? HUB_SIZE, room);
  const [view, setView] = useState<InboxView>("all");
  const [query, setQuery] = useState("");
  const platforms = useHubAccounts();
  const statusOf = useAccountStatus();
  const listed = platforms.flatMap(({ accounts }) => accounts);
  const running = listed.filter((account) => statusOf(account) === "running").length;
  const root = useRef<HTMLElement>(null);
  const search = useRef<HTMLInputElement>(null);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- the keyboard follows what is shown, so that the letters work at once
  useEffect(() => {
    if (shown === null && !root.current?.contains(document.activeElement)) root.current?.focus();
  }, [shown]);

  const onKeyDown = (event: ReactKeyboardEvent) => {
    // Menus and popovers live elsewhere in the document, and their keys are their own.
    if (!event.currentTarget.contains(event.target as Node)) return;
    const take = () => {
      event.preventDefault();
      event.stopPropagation();
    };
    if (event.key === "Escape") return hideMessages();
    if (event.metaKey || event.ctrlKey) {
      const account = /^[1-9]$/.test(event.key) ? listed[Number(event.key) - 1] : undefined;
      if (!account) return;
      take();
      showMessages(account);
      return;
    }
    if (event.altKey || isTyping(event.target)) return;
    if (event.key === "/") {
      take();
      search.current?.focus();
      return;
    }
    const step = { j: 1, k: -1 }[event.key.toLowerCase()];
    if (step === undefined) return;
    const cards = [...(root.current?.querySelectorAll<HTMLElement>("[data-hub-card]") ?? [])];
    if (cards.length === 0) return;
    take();
    const at = cards.indexOf(document.activeElement as HTMLElement);
    cards[at < 0 ? 0 : Math.max(0, Math.min(cards.length - 1, at + step))]!.focus();
  };

  return (
    <section
      ref={root}
      role="dialog"
      aria-modal="false"
      aria-label="Social Hub"
      tabIndex={-1}
      onKeyDown={onKeyDown}
      // Under the page itself, which is drawn over it, and over the panels of T3.
      // It hangs under the top bar, whose button opens and closes it.
      className="@container fixed top-[calc(var(--workspace-controls-top)+var(--workspace-topbar-height)+0.75rem)] right-3 z-31 outline-none"
      style={size}
    >
      <div className="dropdown-glass flex size-full flex-col overflow-hidden rounded-2xl shadow-2xl">
        <header className="flex h-12 shrink-0 items-center gap-2 border-b px-3">
          <span className="shrink-0 font-semibold text-sm">Social Hub</span>
          <span className="truncate text-3xs text-muted-foreground @max-3xl:hidden">
            {listed.length} tài khoản · {running} đang chạy
          </span>
          <span className="flex-1" />
          <Input
            ref={search}
            size="sm"
            type="search"
            className="w-72 min-w-0"
            aria-label="Tìm trong hộp chung"
            placeholder="Tìm người gửi hoặc nội dung   /"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              showInbox();
            }}
            onFocus={() => showInbox()}
          />
          <Button
            variant="ghost-muted"
            size="icon-xs"
            aria-label="Đóng, vẫn nhận tin"
            onClick={hideMessages}
          >
            <XIcon />
          </Button>
        </header>
        <div className="flex min-h-0 flex-1">
          <HubSidebar view={view} onView={setView} />
          <div className="flex min-w-0 flex-1 flex-col">
            {shown === null ? (
              <MessageInbox view={view} query={query} />
            ) : (
              <AccountPage key={shown} account={shown} />
            )}
          </div>
        </div>
        <footer className="flex shrink-0 gap-3 overflow-hidden whitespace-nowrap border-t px-3 py-1.5 text-3xs text-muted-foreground">
          <span>/ tìm · J K chuyển · U đã đọc · P ghim · E lưu trữ · ⌘1–9 tài khoản</span>
          <span className="flex-1" />
          <span className="truncate">Ghim, lưu trữ, đã đọc chỉ lưu ở máy này</span>
        </footer>
      </div>
      {(["x", "y", "both"] as const).map((edge) => (
        <SizeHandle key={edge} edge={edge} />
      ))}
    </section>
  );
}

/** The app's own page: its conversations, and where the user writes. */
function AccountPage({ account }: { readonly account: AccountId }) {
  const app = appOf(account);
  const { name, url } = MESSAGE_APPS[app];
  const panelId = messagePanelId(account);
  const hasFailed = useTabs((tabs) => tabs[panelId]?.navStatus.kind === "LoadFailed");
  const status = STATUS[useAccountStatus()(account)];
  const reload = () => void previewBridge?.navigate(tabIdOf(panelId), url);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- the page is outside React's tree of this window, and takes the keyboard so that the user can type at once
  useEffect(() => focusWebPage(panelId), [panelId]);
  return (
    <>
      <div className="flex h-11 shrink-0 items-center gap-2 border-b px-3">
        <MessageIcon app={app} className="size-6" />
        <div className="min-w-0 flex-1">
          <AccountName account={account} />
          <p className="flex items-center gap-1.5 truncate text-3xs text-muted-foreground">
            <span aria-hidden className={cn("size-1.5 shrink-0 rounded-full", status.dot)} />
            {status.label} · trang web thật
          </p>
        </div>
        <Button size="xs" variant="outline" onClick={showInbox}>
          <ArrowLeftIcon />
          Hộp chung
        </Button>
        <Button variant="ghost-muted" size="icon-xs" aria-label="Tải lại" onClick={reload}>
          <RotateCwIcon />
        </Button>
        <AccountMenu account={account} />
      </div>
      <div className="relative flex min-h-0 flex-1">
        <BrowserSurfaceSlot
          tabId={tabIdOf(panelId)}
          visible={!hasFailed}
          cornerRadius={0}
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
    </>
  );
}

/** The app and the account. A press on it renames the account. */
function AccountName({ account }: { readonly account: AccountId }) {
  const accounts = useAccounts();
  const [isRenaming, setRenaming] = useState(false);
  const name = MESSAGE_APPS[appOf(account)].name;
  if (isRenaming)
    return (
      <form
        onSubmit={(event) => {
          event.preventDefault();
          (document.activeElement as HTMLElement | null)?.blur();
        }}
      >
        <Input
          size="sm"
          autoFocus
          aria-label={`Tên tài khoản ${name}`}
          defaultValue={accounts.names[account] ?? ""}
          placeholder={accountName(account, accounts)}
          onBlur={(event) => {
            renameAccount(account, event.target.value);
            setRenaming(false);
          }}
          onKeyDown={(event) => {
            if (event.key !== "Escape") return;
            event.stopPropagation();
            setRenaming(false);
          }}
        />
      </form>
    );
  return (
    <button
      type="button"
      aria-label={`Đổi tên ${name} · ${accountName(account, accounts)}`}
      onClick={() => setRenaming(true)}
      className="flex max-w-full cursor-pointer items-center gap-1.5 rounded-sm font-medium text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
    >
      <span className="truncate">
        {name} · {accountName(account, accounts)}
      </span>
      <PencilIcon aria-hidden className="size-3 shrink-0 text-muted-foreground" />
    </button>
  );
}

function AccountMenu({ account }: { readonly account: AccountId }) {
  const app = appOf(account);
  const { name, url } = MESSAGE_APPS[app];
  const environmentId = useAtomValue(primaryEnvironmentIdAtom);
  const accounts = useAccounts();
  const isMuted = useMuted((muted) => muted.includes(account));
  const isConnected = useConnected().includes(account);

  /** Signs the account out on this computer, then drops it. Only for an added one. */
  const remove = async () => {
    const api = readLocalApi();
    if (!api || !previewBridge || environmentId === null || account === app) return;
    const label = accountLabel(account, accounts);
    const isSure = await api.dialogs.confirm(
      `Gỡ ${label} và xoá đăng nhập của nó trên máy này? Tài khoản khác không bị ảnh hưởng.`,
    );
    if (!isSure) return;
    disconnect(account);
    try {
      await previewBridge.clearCookies(environmentId, accountProfile(account));
      removeAccount(account);
    } catch {
      toastManager.add({ type: "error", title: `Chưa xoá được đăng nhập của ${label}.` });
    }
  };

  return (
    <Menu>
      <MenuTrigger
        render={<Button variant="ghost-muted" size="icon-xs" aria-label={`Tuỳ chọn cho ${name}`} />}
      >
        <EllipsisIcon />
      </MenuTrigger>
      <MenuPopup align="end">
        <MenuItem onClick={() => addAccount(app)}>
          <PlusIcon />
          Thêm tài khoản {name} khác
        </MenuItem>
        <MenuItem onClick={() => void window.desktopBridge?.openExternal(url)}>
          <ExternalLinkIcon />
          Mở bằng trình duyệt
        </MenuItem>
        <MenuSeparator />
        <MenuItem onClick={() => toggleMuted(account)}>
          {isMuted ? <BellIcon /> : <BellOffIcon />}
          {isMuted ? "Bật thông báo" : "Tắt thông báo"}
        </MenuItem>
        {isConnected ? (
          <MenuItem onClick={() => disconnect(account)}>
            <UnplugIcon />
            Ngừng nhận tin
          </MenuItem>
        ) : null}
        {account === app ? null : (
          <MenuItem variant="destructive" onClick={() => void remove()}>
            <Trash2Icon />
            Gỡ tài khoản và đăng xuất
          </MenuItem>
        )}
      </MenuPopup>
    </Menu>
  );
}

const EDGES = {
  x: "inset-y-0 -left-2 w-2 cursor-ew-resize",
  y: "inset-x-0 -bottom-2 h-2 cursor-ns-resize",
  both: "-bottom-2 -left-2 size-4 cursor-nesw-resize",
};
/** An edge to drag. It lies outside the window, because the page is drawn over the inside. */
export function SizeHandle({ edge }: { readonly edge: keyof typeof EDGES }) {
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
