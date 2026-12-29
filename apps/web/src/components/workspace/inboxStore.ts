/**
 * The conversations of the message center. They come from the notices of the message pages, and
 * stay on this device. Every app window shows the same ones.
 */
import { create } from "zustand";

import {
  type Conversation,
  dismissUnheard,
  dropApp,
  type Inbox,
  lowerCount,
  readAll,
  readInbox,
  readPicture,
  receive,
  setPicture,
  setRead,
  unreadOf,
} from "./inbox.logic";
import {
  MESSAGE_APP_IDS,
  MESSAGE_APPS,
  type MessageAppId,
  messagePanelId,
  type Notice,
  pictureOfNotice,
  pressNotice,
} from "./messages.logic";
import { showMessages, useConnected, useMessages } from "./messagesStore";

const KEY = "t3code:messages:inbox:v1";
const load = () => {
  try {
    return readInbox(localStorage.getItem(KEY));
  } catch {
    return readInbox(null);
  }
};
export const useInbox = create<Inbox>(load);

/** Starts from what is stored, because another window writes it too. */
function write(to: (inbox: Inbox) => Inbox) {
  const before = load();
  const next = to(before);
  if (next === before) return;
  useInbox.setState(next, true);
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // No room left. This window still shows it.
  }
}

if (typeof window !== "undefined")
  window.addEventListener("storage", ({ key }) => {
    if (key === KEY) useInbox.setState(load(), true);
  });

const countOf = (app: MessageAppId) => useMessages.getState()[app]?.unread ?? 0;

useMessages.subscribe((states, before) => {
  for (const app of MESSAGE_APP_IDS) {
    const count = states[app]?.unread ?? 0;
    if (count < (before[app]?.unread ?? 0)) write((inbox) => lowerCount(inbox, app, count));
  }
});
// A disconnected app takes its conversations with it.
useConnected.subscribe((connected, before) => {
  for (const app of before) if (!connected.includes(app)) write((inbox) => dropApp(inbox, app));
});

const pageOf = (app: MessageAppId) =>
  document.querySelector<HTMLElement & { executeJavaScript: (code: string) => Promise<unknown> }>(
    `[data-workspace-web="${CSS.escape(messagePanelId(app))}"] webview`,
  );

/** Records a notice. `page` is asked for the sender's picture, which may take a moment. */
export function hearNotice(
  app: MessageAppId,
  notice: Notice,
  isSeen: boolean,
  page: { executeJavaScript: (code: string) => Promise<unknown> } | null,
) {
  const sender = notice.title || MESSAGE_APPS[app].name;
  write((inbox) =>
    receive(
      inbox,
      { app, sender, preview: notice.body, noticeId: notice.id, at: Date.now() },
      isSeen,
    ),
  );
  void page
    ?.executeJavaScript(pictureOfNotice(notice.id))
    .then((value) => {
      const picture = readPicture(value);
      if (picture) write((inbox) => setPicture(inbox, { app, sender }, picture));
    })
    .catch(() => undefined);
}

/** A page that loaded again counts from scratch. */
export const recount = (app: MessageAppId) =>
  write((inbox) =>
    inbox.dismissed[app] ? { ...inbox, dismissed: { ...inbox.dismissed, [app]: 0 } } : inbox,
  );

export const markRead = (conversation: Conversation, isRead: boolean) =>
  write((inbox) => setRead(inbox, conversation, isRead, countOf(conversation.app)));

export const markRestRead = (app: MessageAppId, unheard: number) =>
  write((inbox) => dismissUnheard(inbox, app, unheard));

export const markAllRead = (apps: ReadonlyArray<MessageAppId>) =>
  write((inbox) => readAll(inbox, apps, countOf));

export function openConversation(conversation: Conversation) {
  markRead(conversation, true);
  showMessages(conversation.app);
  // The page opens the conversation itself, where it still knows the notice.
  void pageOf(conversation.app)
    ?.executeJavaScript(pressNotice(conversation.noticeId))
    .catch(() => undefined);
}

/** The unread conversations of every connected app. */
export function useUnread() {
  const inbox = useInbox();
  const connected = useConnected();
  const counts = useMessages();
  const byApp = new Map(
    connected.map((app) => [app, unreadOf(inbox, app, counts[app]?.unread ?? 0).total]),
  );
  const total = [...byApp.values()].reduce((sum, unread) => sum + unread, 0);
  return { inbox, connected, counts, byApp, total };
}
