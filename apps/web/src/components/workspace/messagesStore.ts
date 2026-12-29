import { create } from "zustand";

import { toastManager } from "../ui/toast";

import { messageToast } from "./messageToast";
import {
  type AccountId,
  accountLabel,
  type Accounts,
  appOf,
  type MessageAppId,
  nextAccount,
  readAccount,
  readAccounts,
  readSize,
  renamed,
  unreadIn,
  type WindowSize,
} from "./messages.logic";

/** The message apps that T3 listens to, and what the popup shows. */
const CONNECTED_KEY = "t3code:messages:connected:v1";
const MUTED_KEY = "t3code:messages:muted:v1";
const ACCOUNTS_KEY = "t3code:messages:accounts:v1";
const SIZE_KEY = "t3code:messages:size:v3";
/** Some titles flash between the count and the name, so a count goes down only when it stays down. */
const SETTLE_MS = 4_000;
/** How long a page has to say what is new, before T3 only says that something is. */
const NOTICE_WAIT_MS = 2_000;

interface MessageState {
  /** Unread messages by the page's own count. */
  readonly unread: number;
  /** Something came in since the user last looked. Not every page has a count. */
  readonly isNew: boolean;
}
export const NO_MESSAGES: MessageState = { unread: 0, isNew: false };
export const useMessages = create<Readonly<Partial<Record<AccountId, MessageState>>>>(() => ({}));
const update = (app: AccountId, change: Partial<MessageState>) => {
  const before = useMessages.getState()[app] ?? NO_MESSAGES;
  useMessages.setState({ [app]: { ...before, ...change } });
};

const loadJson = (key: string): unknown => {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null");
  } catch {
    return null;
  }
};
function loadApps(key: string): ReadonlyArray<AccountId> {
  const saved = loadJson(key);
  return Array.isArray(saved) ? saved.flatMap((value) => readAccount(value) ?? []) : [];
}
export const useMuted = create<ReadonlyArray<AccountId>>(() => loadApps(MUTED_KEY));
export function toggleMuted(app: AccountId) {
  const muted = useMuted.getState();
  const next = muted.includes(app) ? muted.filter((other) => other !== app) : [...muted, app];
  useMuted.setState(next, true);
  localStorage.setItem(MUTED_KEY, JSON.stringify(next));
}

export const useConnected = create<ReadonlyArray<AccountId>>(() => loadApps(CONNECTED_KEY));
const setConnected = (apps: ReadonlyArray<AccountId>) => {
  useConnected.setState(apps, true);
  localStorage.setItem(CONNECTED_KEY, JSON.stringify(apps));
};
export const useAccounts = create<Accounts>(() => readAccounts(loadJson(ACCOUNTS_KEY)));
const setAccounts = (accounts: Accounts) => {
  useAccounts.setState(accounts, true);
  localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts));
};
export const renameAccount = (account: AccountId, name: string) =>
  setAccounts(renamed(useAccounts.getState(), account, name));

// Another app window writes the same lists.
if (typeof window !== "undefined")
  window.addEventListener("storage", ({ key }) => {
    if (key === ACCOUNTS_KEY) useAccounts.setState(readAccounts(loadJson(ACCOUNTS_KEY)), true);
    if (key === MUTED_KEY) useMuted.setState(loadApps(MUTED_KEY), true);
    if (key !== CONNECTED_KEY) return;
    const connected = loadApps(CONNECTED_KEY);
    const dropped = useConnected.getState().filter((app) => !connected.includes(app));
    useConnected.setState(connected, true);
    for (const app of dropped) {
      if (useMessageWindow.getState().app === app) showInbox();
      forget(app);
    }
  });
/** The popup: closed, on what came in on every app (`app` is null), or on the chat of one app. */
export const useMessageWindow = create<{
  readonly isOpen: boolean;
  readonly app: AccountId | null;
}>(() => ({ isOpen: false, app: null }));
/** Opens the chat of an account, and connects it the first time. */
export function showMessages(app: AccountId) {
  const connected = useConnected.getState();
  if (!connected.includes(app)) setConnected([...connected, app]);
  useMessageWindow.setState({ isOpen: true, app });
}
export const showInbox = () => useMessageWindow.setState({ isOpen: true, app: null });
/** The pages keep running, so messages still come in. */
export const hideMessages = () => useMessageWindow.setState({ isOpen: false, app: null });
export function disconnect(app: AccountId) {
  if (useMessageWindow.getState().app === app) showInbox();
  setConnected(useConnected.getState().filter((other) => other !== app));
  forget(app);
}
/** Opens an app: its first sign-in, or one more when that one is in use. */
export function addAccount(app: MessageAppId) {
  if (!useConnected.getState().includes(app)) return showMessages(app);
  const accounts = useAccounts.getState();
  const account = nextAccount(app, accounts);
  setAccounts({ ...accounts, added: [...accounts.added, account] });
  showMessages(account);
}
/** Takes an added account off the list. Its sign-in must be cleared first. */
export function removeAccount(account: AccountId) {
  disconnect(account);
  const accounts = renamed(useAccounts.getState(), account, "");
  setAccounts({ ...accounts, added: accounts.added.filter((other) => other !== account) });
  if (useMuted.getState().includes(account)) toggleMuted(account);
}

/** The size the user dragged the chat to, the same for every app. */
export const useSize = create<{ readonly size: WindowSize | null }>(() => ({
  size: readSize(loadJson(SIZE_KEY)),
}));
export function setSize(size: WindowSize | null) {
  useSize.setState({ size });
  localStorage.setItem(SIZE_KEY, JSON.stringify(size));
}

interface Alert {
  readonly title: string;
  readonly body: string;
  readonly onPress: () => void;
}
/** The last toast of each app: a busy conversation must not fill the screen. */
const toasts = new Map<AccountId, string>();
/**
 * In T3 while the user is there, and from macOS while they are not. Every notification carries the
 * name of its app, so that no page can pass for T3 or another.
 */
export function alertUser(app: AccountId, { title, body, onPress }: Alert) {
  if (useMuted.getState().includes(app)) return;
  const name = accountLabel(app, useAccounts.getState());
  const heading = title === "" || title === name ? name : `${name} · ${title}`;
  if (document.visibilityState === "visible" && document.hasFocus()) {
    // The hub's list already shows it, and a toast would cover the hub's own buttons.
    const hub = useMessageWindow.getState();
    if (hub.isOpen && hub.app === null) return;
    const last = toasts.get(app);
    if (last !== undefined) toastManager.close(last);
    const id = toastManager.add(
      messageToast(appOf(app), heading, body, () => {
        toastManager.close(id);
        onPress();
      }),
    );
    toasts.set(app, id);
    return;
  }
  if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
  const notification = new Notification(heading, { body, silent: true });
  notification.addEventListener("click", () => {
    notification.close();
    window.focus();
    void window.desktopBridge?.revealWindow().catch(() => undefined);
    onPress();
  });
}

const timers = new Map<AccountId, { down?: number; notice?: number }>();
const timersOf = (app: AccountId) => {
  const found = timers.get(app) ?? {};
  timers.set(app, found);
  return found;
};
/** Apps whose title was read once. Messages from before that are old. */
const started = new Set<AccountId>();
const lastNotice = new Map<AccountId, number>();

export function noteNotice(app: AccountId, isSeen: boolean) {
  lastNotice.set(app, Date.now());
  window.clearTimeout(timersOf(app).notice);
  if (!isSeen) update(app, { isNew: true });
}

/** Reads the count in a title. `onMore` runs when it went up and the page itself said nothing. */
export function noteTitle(app: AccountId, title: string, onMore: () => void) {
  if (title === "") return;
  const count = unreadIn(appOf(app), title);
  const before = useMessages.getState()[app]?.unread ?? 0;
  const timer = timersOf(app);
  if (count >= before) {
    window.clearTimeout(timer.down);
    delete timer.down;
  } else {
    timer.down ??= window.setTimeout(() => {
      delete timer.down;
      update(app, count === 0 ? NO_MESSAGES : { unread: count });
    }, SETTLE_MS);
    return;
  }
  if (count === before && started.has(app)) return;
  update(app, { unread: count });
  const isFirst = !started.has(app);
  started.add(app);
  if (isFirst || count === before) return;
  if (Date.now() - (lastNotice.get(app) ?? 0) < NOTICE_WAIT_MS) return;
  window.clearTimeout(timer.notice);
  timer.notice = window.setTimeout(onMore, NOTICE_WAIT_MS);
}

export const markSeen = (app: AccountId) => {
  if (useMessages.getState()[app]?.isNew) update(app, { isNew: false });
};

/** Forgets an app that was disconnected. */
function forget(app: AccountId) {
  const timer = timersOf(app);
  window.clearTimeout(timer.down);
  window.clearTimeout(timer.notice);
  timers.delete(app);
  started.delete(app);
  lastNotice.delete(app);
  useMessages.setState({ [app]: NO_MESSAGES });
}
