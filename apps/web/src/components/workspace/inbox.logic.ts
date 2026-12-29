import * as Option from "effect/Option";
import * as Schema from "effect/Schema";

import { MESSAGE_APP_IDS, type MessageAppId } from "./messages.logic";

const Conversation = Schema.Struct({
  app: Schema.Literals(MESSAGE_APP_IDS),
  /** The title of the page's notice: a person, or a group. */
  sender: Schema.String,
  preview: Schema.String,
  /** Milliseconds since 1970, when T3 heard of it. */
  at: Schema.Number,
  /** Messages heard since it was last read. */
  unread: Schema.Number,
  /** The notice in the page, for pressing it. A page that loads again has forgotten it. */
  noticeId: Schema.Number,
  picture: Schema.optionalKey(Schema.String),
  /** Read here while the app still counts it. */
  isDismissed: Schema.optionalKey(Schema.Boolean),
});
export type Conversation = typeof Conversation.Type;

const Inbox = Schema.Struct({
  /** Newest first. */
  conversations: Schema.Array(Conversation),
  /** How much of each app's own unread count the user marked read here. */
  dismissed: Schema.Record(Schema.String, Schema.Number),
});
export type Inbox = typeof Inbox.Type;
export const EMPTY_INBOX: Inbox = { conversations: [], dismissed: {} };

const MOST = 100;
const decode = Schema.decodeUnknownOption(Schema.fromJsonString(Inbox));
export const readInbox = (stored: string | null): Inbox =>
  stored === null ? EMPTY_INBOX : Option.getOrElse(decode(stored), () => EMPTY_INBOX);

type Key = Pick<Conversation, "app" | "sender">;
const isSame = (a: Key, b: Key) => a.app === b.app && a.sender === b.sender;

const dismiss = (inbox: Inbox, app: MessageAppId, by: number): Inbox["dismissed"] => ({
  ...inbox.dismissed,
  [app]: Math.max(0, (inbox.dismissed[app] ?? 0) + by),
});

export function receive(
  inbox: Inbox,
  message: Pick<Conversation, "app" | "sender" | "preview" | "noticeId" | "at">,
  isSeen: boolean,
): Inbox {
  const before = inbox.conversations.find((other) => isSame(other, message));
  const { isDismissed: _, ...kept } = before ?? {};
  return {
    conversations: [
      { ...kept, ...message, unread: isSeen ? 0 : (before?.unread ?? 0) + 1 },
      ...inbox.conversations.filter((other) => other !== before),
    ].slice(0, MOST),
    // Its new message counts again.
    dismissed: before?.isDismissed ? dismiss(inbox, message.app, -1) : inbox.dismissed,
  };
}

const change = (inbox: Inbox, key: Key, to: (before: Conversation) => Conversation): Inbox => ({
  ...inbox,
  conversations: inbox.conversations.map((other) => (isSame(other, key) ? to(other) : other)),
});

export const setPicture = (inbox: Inbox, key: Key, picture: string): Inbox =>
  change(inbox, key, (before) => ({ ...before, picture }));

/** `count` is what the app itself says is unread. */
export function setRead(inbox: Inbox, key: Key, isRead: boolean, count: number): Inbox {
  const before = inbox.conversations.find((other) => isSame(other, key));
  if (!before || isRead === (before.unread === 0)) return inbox;
  if (isRead) {
    const isCounted = (inbox.dismissed[key.app] ?? 0) < count;
    return {
      ...change(inbox, key, (old) => ({ ...old, unread: 0, isDismissed: isCounted })),
      dismissed: isCounted ? dismiss(inbox, key.app, 1) : inbox.dismissed,
    };
  }
  return {
    ...change(inbox, key, ({ isDismissed: _, ...old }) => ({ ...old, unread: 1 })),
    dismissed: before.isDismissed ? dismiss(inbox, key.app, -1) : inbox.dismissed,
  };
}

export function readAll(
  inbox: Inbox,
  apps: ReadonlyArray<MessageAppId>,
  countOf: (app: MessageAppId) => number,
): Inbox {
  return {
    conversations: inbox.conversations.map((other) =>
      apps.includes(other.app) && other.unread > 0
        ? { ...other, unread: 0, isDismissed: countOf(other.app) > 0 }
        : other,
    ),
    dismissed: {
      ...inbox.dismissed,
      ...Object.fromEntries(apps.map((app) => [app, countOf(app)])),
    },
  };
}

/** Marks read the part of an app's count that no notice told T3 about. */
export const dismissUnheard = (inbox: Inbox, app: MessageAppId, unheard: number): Inbox => ({
  ...inbox,
  dismissed: dismiss(inbox, app, unheard),
});

/** The app's own count went down: it was read there. */
export function lowerCount(inbox: Inbox, app: MessageAppId, count: number): Inbox {
  const dismissed = Math.min(inbox.dismissed[app] ?? 0, count);
  const isDone = (other: Conversation) => count === 0 && other.app === app && other.unread > 0;
  if (dismissed === (inbox.dismissed[app] ?? 0) && !inbox.conversations.some(isDone)) return inbox;
  return {
    conversations: inbox.conversations.map((other) =>
      isDone(other) ? { ...other, unread: 0 } : other,
    ),
    dismissed: { ...inbox.dismissed, [app]: dismissed },
  };
}

export const dropApp = (inbox: Inbox, app: MessageAppId): Inbox => ({
  conversations: inbox.conversations.filter((other) => other.app !== app),
  dismissed: { ...inbox.dismissed, [app]: 0 },
});

/**
 * What is unread in an app: the conversations heard here, or the app's own count when that is
 * higher. `unheard` is the part of the count that no notice told T3 about.
 */
export function unreadOf(inbox: Inbox, app: MessageAppId, count: number) {
  const heard = inbox.conversations.filter((other) => other.app === app && other.unread > 0).length;
  const total = Math.max(heard, count - (inbox.dismissed[app] ?? 0));
  return { total, unheard: total - heard };
}

/** Lower case and without accents, so that "duc" finds "Đức". */
const plain = (text: string) =>
  text.normalize("NFD").replace(/\p{M}/gu, "").replace(/đ/gi, "d").toLowerCase();

export function findConversations(
  inbox: Inbox,
  filter: {
    readonly query: string;
    readonly isUnreadOnly: boolean;
    readonly app: MessageAppId | null;
  },
): ReadonlyArray<Conversation> {
  const query = plain(filter.query.trim());
  return inbox.conversations.filter(
    (other) =>
      (filter.app === null || other.app === filter.app) &&
      (!filter.isUnreadOnly || other.unread > 0) &&
      plain(`${other.sender} ${other.preview}`).includes(query),
  );
}

const MAX_PICTURE = 40_000;
/** A picture as the page handed it over. Anything but an image address is left out. */
export const readPicture = (value: unknown): string | null =>
  typeof value === "string" &&
  value.length <= MAX_PICTURE &&
  (value.startsWith("data:image/") || value.startsWith("https://"))
    ? value
    : null;
