import { create } from "zustand";

import { MESSAGE_APP_IDS, MESSAGE_APPS, type MessageAppId, unreadIn } from "./messages.logic";

const MUTED_KEY = "t3code:messages:muted:v1";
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
/** Another app window that has the page of an app, by app. An app runs in one window at a time. */
export const useAppsElsewhere = create<Readonly<Partial<Record<MessageAppId, string>>>>(() => ({}));

const update = (app: MessageAppId, change: Partial<MessageState>) => {
  const before = useMessages.getState()[app] ?? NO_MESSAGES;
  useMessages.setState({ [app]: { ...before, ...change } });
};

function loadMuted(): ReadonlyArray<MessageAppId> {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(MUTED_KEY) ?? "[]");
    return Array.isArray(saved) ? MESSAGE_APP_IDS.filter((app) => saved.includes(app)) : [];
  } catch {
    return [];
  }
}
export const useMuted = create<ReadonlyArray<MessageAppId>>(loadMuted);
export function toggleMuted(app: MessageAppId) {
  const muted = useMuted.getState();
  const next = muted.includes(app) ? muted.filter((other) => other !== app) : [...muted, app];
  useMuted.setState(next, true);
  localStorage.setItem(MUTED_KEY, JSON.stringify(next));
}

interface Alert {
  readonly title: string;
  readonly body: string;
  readonly onPress: () => void;
}
/** Every notification carries the name of its app, so that no page can pass for T3 or another. */
export function alertUser(app: MessageAppId, { title, body, onPress }: Alert) {
  if (useMuted.getState().includes(app)) return;
  if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
  const { name } = MESSAGE_APPS[app];
  const notification = new Notification(
    title === "" || title === name ? name : `${name} · ${title}`,
    {
      body,
      silent: true,
    },
  );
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
export function forget(app: MessageAppId) {
  const timer = timersOf(app);
  window.clearTimeout(timer.down);
  window.clearTimeout(timer.notice);
  timers.delete(app);
  started.delete(app);
  lastNotice.delete(app);
  useMessages.setState({ [app]: NO_MESSAGES });
}
