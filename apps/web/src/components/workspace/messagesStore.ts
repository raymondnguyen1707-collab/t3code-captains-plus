import { create } from "zustand";

import { toastManager } from "../ui/toast";

import { messageToast } from "./messageToast";
import {
  MESSAGE_APP_IDS,
  MESSAGE_APPS,
  type MessageAppId,
  readSize,
  unreadIn,
  type WindowSize,
} from "./messages.logic";

/** The message apps that T3 listens to, and what the popup shows. */
const CONNECTED_KEY = "t3code:messages:connected:v1";
const MUTED_KEY = "t3code:messages:muted:v1";
const SIZE_KEY = "t3code:messages:size:v2";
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
export const useMessages = create<Readonly<Partial<Record<MessageAppId, MessageState>>>>(
  () => ({}),
);
const update = (app: MessageAppId, change: Partial<MessageState>) => {
  const before = useMessages.getState()[app] ?? NO_MESSAGES;
  useMessages.setState({ [app]: { ...before, ...change } });
};

function loadApps(key: string): ReadonlyArray<MessageAppId> {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(key) ?? "[]");
    return Array.isArray(saved) ? MESSAGE_APP_IDS.filter((app) => saved.includes(app)) : [];
  } catch {
    return [];
  }
}
export const useMuted = create<ReadonlyArray<MessageAppId>>(() => loadApps(MUTED_KEY));
export function toggleMuted(app: MessageAppId) {
  const muted = useMuted.getState();
  const next = muted.includes(app) ? muted.filter((other) => other !== app) : [...muted, app];
  useMuted.setState(next, true);
  localStorage.setItem(MUTED_KEY, JSON.stringify(next));
}

export const useConnected = create<ReadonlyArray<MessageAppId>>(() => loadApps(CONNECTED_KEY));
const setConnected = (apps: ReadonlyArray<MessageAppId>) => {
  useConnected.setState(apps, true);
  localStorage.setItem(CONNECTED_KEY, JSON.stringify(apps));
};
// Another app window writes the same lists.
if (typeof window !== "undefined")
  window.addEventListener("storage", ({ key }) => {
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
  readonly app: MessageAppId | null;
}>(() => ({ isOpen: false, app: null }));
/** Opens the chat of an app, and connects it the first time. */
export function showMessages(app: MessageAppId) {
  const connected = useConnected.getState();
  if (!connected.includes(app)) setConnected([...connected, app]);
  useMessageWindow.setState({ isOpen: true, app });
}
export const showInbox = () => useMessageWindow.setState({ isOpen: true, app: null });
/** The pages keep running, so messages still come in. */
export const hideMessages = () => useMessageWindow.setState({ isOpen: false, app: null });
export function disconnect(app: MessageAppId) {
  if (useMessageWindow.getState().app === app) showInbox();
  setConnected(useConnected.getState().filter((other) => other !== app));
  forget(app);
}

/** The size the user dragged the chat to, the same for every app. */
export const useSize = create<{ readonly size: WindowSize | null }>(() => {
  try {
    return { size: readSize(JSON.parse(localStorage.getItem(SIZE_KEY) ?? "null")) };
  } catch {
    return { size: null };
  }
});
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
const toasts = new Map<MessageAppId, string>();
/**
 * In T3 while the user is there, and from macOS while they are not. Every notification carries the
 * name of its app, so that no page can pass for T3 or another.
 */
export function alertUser(app: MessageAppId, { title, body, onPress }: Alert) {
  if (useMuted.getState().includes(app)) return;
  const { name } = MESSAGE_APPS[app];
  const heading = title === "" || title === name ? name : `${name} · ${title}`;
  if (document.visibilityState === "visible" && document.hasFocus()) {
    const last = toasts.get(app);
    if (last !== undefined) toastManager.close(last);
    const id = toastManager.add(
      messageToast(app, heading, body, () => {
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

const timers = new Map<MessageAppId, { down?: number; notice?: number }>();
const timersOf = (app: MessageAppId) => {
  const found = timers.get(app) ?? {};
  timers.set(app, found);
  return found;
};
/** Apps whose title was read once. Messages from before that are old. */
const started = new Set<MessageAppId>();
const lastNotice = new Map<MessageAppId, number>();

export function noteNotice(app: MessageAppId, isSeen: boolean) {
  lastNotice.set(app, Date.now());
  window.clearTimeout(timersOf(app).notice);
  if (!isSeen) update(app, { isNew: true });
}

/** Reads the count in a title. `onMore` runs when it went up and the page itself said nothing. */
export function noteTitle(app: MessageAppId, title: string, onMore: () => void) {
  if (title === "") return;
  const count = unreadIn(app, title);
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

export const markSeen = (app: MessageAppId) => {
  if (useMessages.getState()[app]?.isNew) update(app, { isNew: false });
};

/** Forgets an app that was disconnected. */
function forget(app: MessageAppId) {
  const timer = timersOf(app);
  window.clearTimeout(timer.down);
  window.clearTimeout(timer.notice);
  timers.delete(app);
  started.delete(app);
  lastNotice.delete(app);
  useMessages.setState({ [app]: NO_MESSAGES });
}
