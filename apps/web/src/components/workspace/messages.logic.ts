import { windowKey } from "~/appWindow";

interface MessageApp {
  readonly name: string;
  readonly url: string;
  /** The group the app starts in. */
  readonly category: string;
  /** Where the page's title says how many messages are unread. */
  readonly unread: RegExp;
  /** Stays off until the user adds it. */
  readonly isExtra?: boolean;
}
const LEADING_COUNT = /^\((\d+)\+?\)/;
const KNOWN_APPS = {
  whatsapp: {
    name: "WhatsApp",
    url: "https://web.whatsapp.com/",
    category: "Messaging",
    unread: LEADING_COUNT,
  },
  telegram: {
    name: "Telegram",
    url: "https://web.telegram.org/a/",
    category: "Messaging",
    unread:
      /^\((\d+)\+?\)|^Telegram.*\((\d+)\+?\)|^(\d+) (?:new |unread )?(?:notification|message)/i,
  },
  zalo: {
    name: "Zalo",
    url: "https://chat.zalo.me/",
    category: "Messaging",
    unread: /^\((\d+)\+?\)|^Zalo.*\((\d+)\+?\)/i,
  },
  slack: {
    name: "Slack",
    url: "https://app.slack.com/client",
    category: "Messaging",
    unread: /^\((\d+)\+?\)|\b(\d+) new items?\b/i,
  },
  messenger: {
    name: "Messenger",
    url: "https://www.messenger.com/",
    category: "Messaging",
    unread: LEADING_COUNT,
    isExtra: true,
  },
  discord: {
    name: "Discord",
    url: "https://discord.com/app",
    category: "Messaging",
    unread: LEADING_COUNT,
    isExtra: true,
  },
  googlechat: {
    name: "Google Chat",
    url: "https://chat.google.com/",
    category: "Messaging",
    unread: LEADING_COUNT,
    isExtra: true,
  },
  microsoftteams: {
    name: "Microsoft Teams",
    url: "https://teams.microsoft.com/v2/",
    category: "Messaging",
    unread: LEADING_COUNT,
    isExtra: true,
  },
} satisfies Readonly<Record<string, MessageApp>>;
export type MessageAppId = keyof typeof KNOWN_APPS;
export const MESSAGE_APPS: Readonly<Record<MessageAppId, MessageApp>> = KNOWN_APPS;
export const MESSAGE_APP_IDS = Object.keys(KNOWN_APPS) as ReadonlyArray<MessageAppId>;

export interface WindowSize {
  readonly width: number;
  readonly height: number;
}
/** Wide enough for the list of conversations beside the open one. */
export const DEFAULT_SIZES: Readonly<Record<MessageAppId, WindowSize>> = {
  whatsapp: { width: 1040, height: 780 },
  telegram: { width: 1000, height: 780 },
  zalo: { width: 1080, height: 780 },
  slack: { width: 1120, height: 800 },
  messenger: { width: 1040, height: 780 },
  discord: { width: 1120, height: 800 },
  googlechat: { width: 1080, height: 780 },
  microsoftteams: { width: 1120, height: 800 },
};
const SMALLEST: WindowSize = { width: 380, height: 360 };
const within = (value: number, min: number, max: number) =>
  Math.round(Math.max(min, Math.min(value, max)));
/** A size that is no smaller than a conversation needs and no larger than its room. */
export const sizeWithin = (size: WindowSize, room: WindowSize): WindowSize => ({
  width: within(size.width, Math.min(SMALLEST.width, room.width), room.width),
  height: within(size.height, Math.min(SMALLEST.height, room.height), room.height),
});
/** Sizes as they were stored. Anything else is left out. */
export function readSizes(value: unknown): Readonly<Partial<Record<MessageAppId, WindowSize>>> {
  if (typeof value !== "object" || value === null) return {};
  return Object.fromEntries(
    MESSAGE_APP_IDS.flatMap((app) => {
      const { width, height } = ((value as Record<string, unknown>)[app] ??
        {}) as Partial<WindowSize>;
      return Number.isFinite(width) && Number.isFinite(height) ? [[app, { width, height }]] : [];
    }),
  );
}

const PANEL_PREFIX = "messages-";
/** Names the page of an app the way the panels of the workspace are named. */
export const messagePanelId = (app: MessageAppId) => windowKey(`${PANEL_PREFIX}${app}`);
/** Whether this is a message app of this window. The desktop tells every window of every page. */
export const isMessagePanel = (panelId: string) =>
  MESSAGE_APP_IDS.some((app) => messagePanelId(app) === panelId);

/**
 * The browser profile of these pages. Agents browse with the user's own profile, so a sign-in kept
 * here is one they cannot open messages with.
 */
export const MESSAGES_PROFILE = "captains-messages";

export function unreadIn(app: MessageAppId, title: string): number {
  const found = MESSAGE_APPS[app].unread.exec(title.trim());
  return Number(found?.slice(1).find((count) => count !== undefined) ?? 0);
}

/** What a page wanted to notify the user about. `id` names it when the user clicks on it. */
export interface Notice {
  readonly id: number;
  readonly title: string;
  readonly body: string;
}
const MAX_TITLE = 120;
const MAX_BODY = 300;
const line = (value: unknown, max: number) =>
  typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, max) : "";

/** Notices as the page handed them over. The page is not trusted to send what it should. */
export function readNotices(value: unknown): ReadonlyArray<Notice> {
  if (!Array.isArray(value)) return [];
  return value.slice(-20).flatMap((entry: unknown) => {
    if (typeof entry !== "object" || entry === null) return [];
    const { id, title, body } = entry as Record<string, unknown>;
    const notice = { title: line(title, MAX_TITLE), body: line(body, MAX_BODY) };
    return Number.isSafeInteger(id) && (notice.title !== "" || notice.body !== "")
      ? [{ id: id as number, ...notice }]
      : [];
  });
}

const HOOK_NAME = "__captainsMessages";
/**
 * Runs in the page. The desktop app refuses notifications from web pages, so this takes the place
 * of the browser's own and keeps each one until T3 asks for it.
 */
export const INSTALL_HOOK = `(() => {
  if (window.${HOOK_NAME}) return;
  const waiting = [];
  const shown = new Map();
  let last = 0;
  let answer = null;
  const flush = () => {
    if (!answer || waiting.length === 0) return;
    const reply = answer;
    answer = null;
    reply(waiting.splice(0));
  };
  const add = (title, options, notification) => {
    const id = ++last;
    shown.set(id, notification);
    if (shown.size > 50) shown.delete(shown.keys().next().value);
    waiting.push({ id, title: String(title ?? ""), body: String(options?.body ?? "") });
    if (waiting.length > 20) waiting.shift();
    flush();
  };
  class PageNotification extends EventTarget {
    static get permission() { return "granted"; }
    static get maxActions() { return 0; }
    static requestPermission(done) {
      if (typeof done === "function") done("granted");
      return Promise.resolve("granted");
    }
    onclick = null; onclose = null; onerror = null; onshow = null;
    constructor(title, options = {}) {
      super();
      this.title = String(title);
      this.body = String(options?.body ?? "");
      this.tag = String(options?.tag ?? "");
      this.icon = String(options?.icon ?? "");
      this.data = options?.data ?? null;
      this.silent = options?.silent ?? null;
      add(title, options, this);
      setTimeout(() => this.#tell("show"), 0);
    }
    #tell(type) {
      const event = new Event(type, { cancelable: true });
      this.dispatchEvent(event);
      const listener = this["on" + type];
      if (typeof listener === "function") listener.call(this, event);
    }
    press() { this.#tell("click"); }
    close() { setTimeout(() => this.#tell("close"), 0); }
  }
  Object.defineProperty(window, "Notification", { value: PageNotification, configurable: true, writable: true });
  if (window.ServiceWorkerRegistration)
    ServiceWorkerRegistration.prototype.showNotification = function (title, options) {
      add(title, options, null);
      return Promise.resolve();
    };
  const query = navigator.permissions?.query?.bind(navigator.permissions);
  if (query)
    navigator.permissions.query = async (wanted) => {
      if (wanted?.name !== "notifications") return query(wanted);
      const status = new EventTarget();
      return Object.assign(status, { name: "notifications", state: "granted", onchange: null });
    };
  Object.defineProperty(window, "${HOOK_NAME}", {
    value: {
      next: () => new Promise((reply) => {
        answer?.([]);
        answer = reply;
        flush();
      }),
      press: (id) => shown.get(id)?.press(),
    },
  });
})()`;
export const NEXT_NOTICES = `window.${HOOK_NAME}.next()`;
export const pressNotice = (id: number) => `window.${HOOK_NAME}?.press(${Math.trunc(id)})`;
