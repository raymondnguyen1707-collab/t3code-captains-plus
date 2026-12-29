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
  instagram: {
    name: "Instagram",
    url: "https://www.instagram.com/direct/inbox/",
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
  // Not "x" and "tiktok": those ids name the feeds in the workspace, which the assistant opens.
  xchat: {
    name: "X",
    url: "https://x.com/i/chat",
    category: "Messaging",
    unread: LEADING_COUNT,
    isExtra: true,
  },
  tiktokdm: {
    name: "TikTok",
    url: "https://www.tiktok.com/messages",
    category: "Messaging",
    unread: LEADING_COUNT,
    isExtra: true,
  },
} satisfies Readonly<Record<string, MessageApp>>;
export type MessageAppId = keyof typeof KNOWN_APPS;
export const MESSAGE_APPS: Readonly<Record<MessageAppId, MessageApp>> = KNOWN_APPS;
export const MESSAGE_APP_IDS = Object.keys(KNOWN_APPS) as ReadonlyArray<MessageAppId>;

/** One sign-in to an app. The first is named like the app, further ones `app~2`, `app~3`. */
export type AccountId = MessageAppId | `${MessageAppId}~${number}`;
export const appOf = (account: AccountId) => account.split("~")[0] as MessageAppId;
const ACCOUNT = /^([a-z]+)(?:~([2-9]|[1-9]\d+))?$/;
export function readAccount(value: unknown): AccountId | null {
  if (typeof value !== "string") return null;
  const app = ACCOUNT.exec(value)?.[1];
  return MESSAGE_APP_IDS.some((known) => known === app) ? (value as AccountId) : null;
}

export interface Accounts {
  /** Sign-ins added beside an app's first. */
  readonly added: ReadonlyArray<AccountId>;
  /** What the user calls an account. */
  readonly names: Readonly<Partial<Record<AccountId, string>>>;
}
export const NO_ACCOUNTS: Accounts = { added: [], names: {} };
const MAX_NAME = 40;
/** The accounts as they were stored, leaving out what makes no sense. */
export function readAccounts(stored: unknown): Accounts {
  if (typeof stored !== "object" || stored === null) return NO_ACCOUNTS;
  const { added, names } = stored as Record<string, unknown>;
  return {
    added: Array.isArray(added)
      ? [...new Set(added.flatMap((value) => readAccount(value) ?? []))].filter(
          (account) => account !== appOf(account),
        )
      : [],
    names: Object.fromEntries(
      Object.entries(typeof names === "object" && names !== null ? names : {}).flatMap(
        ([account, name]) =>
          readAccount(account) && typeof name === "string"
            ? [[account, name.slice(0, MAX_NAME)]]
            : [],
      ),
    ),
  };
}
/** The accounts of one app, the first sign-in first. */
export const accountsOf = (app: MessageAppId, { added }: Accounts): ReadonlyArray<AccountId> => [
  app,
  ...added.filter((account) => appOf(account) === app),
];
/** The id for one more sign-in to an app. */
export function nextAccount(app: MessageAppId, { added }: Accounts): AccountId {
  let number = 2;
  while (added.includes(`${app}~${number}`)) number += 1;
  return `${app}~${number}`;
}
export function renamed(accounts: Accounts, account: AccountId, name: string): Accounts {
  const { [account]: _, ...names } = accounts.names;
  const trimmed = name.trim().slice(0, MAX_NAME);
  return { ...accounts, names: trimmed ? { ...names, [account]: trimmed } : names };
}
/** What the user calls an account, or its number among the app's accounts. */
export const accountName = (account: AccountId, accounts: Accounts) =>
  accounts.names[account] ??
  `Tài khoản ${accountsOf(appOf(account), accounts).indexOf(account) + 1}`;
/** The app, and which account where there is something to tell apart. */
export function accountLabel(account: AccountId, accounts: Accounts) {
  const app = appOf(account);
  const isPlain = !accounts.names[account] && accountsOf(app, accounts).length === 1;
  return isPlain
    ? MESSAGE_APPS[app].name
    : `${MESSAGE_APPS[app].name} · ${accountName(account, accounts)}`;
}

export interface WindowSize {
  readonly width: number;
  readonly height: number;
}
/** Most of T3's window: the accounts beside a chat app at its full width. */
export const HUB_SIZE: WindowSize = { width: 1440, height: 2000 };
const SMALLEST: WindowSize = { width: 640, height: 420 };
const within = (value: number, min: number, max: number) =>
  Math.round(Math.max(min, Math.min(value, max)));
/** A size that is no smaller than a conversation needs and no larger than its room. */
export const sizeWithin = (size: WindowSize, room: WindowSize): WindowSize => ({
  width: within(size.width, Math.min(SMALLEST.width, room.width), room.width),
  height: within(size.height, Math.min(SMALLEST.height, room.height), room.height),
});
/** The size as it was stored, or null for anything else. */
export function readSize(value: unknown): WindowSize | null {
  if (typeof value !== "object" || value === null) return null;
  const { width, height } = value as Partial<WindowSize>;
  return Number.isFinite(width) && Number.isFinite(height)
    ? { width: width!, height: height! }
    : null;
}

const PANEL_PREFIX = "messages-";
/** Names the page of an app the way the panels of the workspace are named. */
export const messagePanelId = (account: AccountId) => windowKey(`${PANEL_PREFIX}${account}`);
/** Whether this is a message app of this window. The desktop tells every window of every page. */
export function isMessagePanel(panelId: string) {
  if (!panelId.startsWith(PANEL_PREFIX)) return false;
  const account = readAccount(panelId.slice(PANEL_PREFIX.length).split("@")[0]);
  return account !== null && messagePanelId(account) === panelId;
}

/**
 * The browser profile of these pages. Agents browse with the user's own profile, so a sign-in kept
 * here is one they cannot open messages with.
 */
export const MESSAGES_PROFILE = "captains-messages";
/** First sign-ins share one profile. A further account needs cookies of its own. */
export const accountProfile = (account: AccountId) =>
  account === appOf(account) ? MESSAGES_PROFILE : `${MESSAGES_PROFILE}:${account}`;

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
  let last = Date.now();
  let answer = null;
  const flush = () => {
    if (!answer || waiting.length === 0) return;
    const reply = answer;
    answer = null;
    reply(waiting.splice(0));
  };
  const add = (title, options, notification) => {
    const id = ++last;
    shown.set(id, { notification, icon: String(options?.icon ?? "") });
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
      press: (id) => shown.get(id)?.notification?.press(),
      picture: (id) => new Promise((done) => {
        const url = shown.get(id)?.icon;
        if (!url) return done("");
        const image = new Image();
        image.crossOrigin = "anonymous";
        image.onload = () => {
          try {
            const canvas = document.createElement("canvas");
            canvas.width = canvas.height = 64;
            canvas.getContext("2d").drawImage(image, 0, 0, 64, 64);
            done(canvas.toDataURL("image/webp", 0.8));
          } catch {
            done("");
          }
        };
        // A picture the page may not read can still be shown from its address.
        image.onerror = () => done(url);
        image.src = url;
      }),
    },
  });
})()`;
export const NEXT_NOTICES = `window.${HOOK_NAME}.next()`;
export const pressNotice = (id: number) => `window.${HOOK_NAME}?.press(${Math.trunc(id)})`;
export const pictureOfNotice = (id: number) => `window.${HOOK_NAME}?.picture(${Math.trunc(id)})`;
