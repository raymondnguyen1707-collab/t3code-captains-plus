import { EnvironmentId, ThreadId } from "@t3tools/contracts";

import { DraftId } from "../../composerDraftStore";
import type { HubSection } from "./appHub.logic";
import {
  arrange,
  type Drop,
  idsOf,
  type Layout,
  MAX_PANELS,
  placeAnywhere,
  placeAtEdge,
  placeBeside,
  readLayout,
  removePanel,
  replacePanel,
  type Side,
  swapPanels,
  type Template,
} from "./layout.logic";

interface App {
  readonly name: string;
  readonly url: string;
  readonly shortcut: string;
  /** The group a new app starts in. The user can move it to any other. */
  readonly category: string;
  /** Another address the app sends its visitors to. */
  readonly alias?: string;
  /** Signs in to a browser profile of its own, which agents do not browse with. */
  readonly isPrivate?: boolean;
  /** Stays off until the user adds it. */
  readonly isExtra?: boolean;
  /** One line about the app, on the first page of the app hub. */
  readonly description?: string;
  /** The part of the app hub it belongs to. */
  readonly section?: HubSection;
}
/** A site stays off until added. Messages are in the social hub, so a site is only for browsing. */
const social = (name: string, url: string): App => ({
  name,
  url,
  category: "Social",
  shortcut: "",
  isPrivate: true,
  isExtra: true,
});
const KNOWN_APPS = {
  chatgpt: { name: "ChatGPT", url: "https://chatgpt.com/", category: "AI Tools", shortcut: "1" },
  notebooklm: {
    name: "NotebookLM",
    url: "https://notebooklm.google.com/",
    alias: "https://notebook.google.com/",
    category: "AI Tools",
    shortcut: "2",
  },
  x: { name: "X", url: "https://x.com/", category: "Social", shortcut: "3", isExtra: true },
  facebook: social("Facebook", "https://www.facebook.com/"),
  instagram: social("Instagram", "https://www.instagram.com/"),
  tiktok: social("TikTok", "https://www.tiktok.com/"),
  youtube: social("YouTube", "https://www.youtube.com/"),
  threads: social("Threads", "https://www.threads.com/"),
  linkedin: social("LinkedIn", "https://www.linkedin.com/"),
  reddit: social("Reddit", "https://www.reddit.com/"),
  pinterest: social("Pinterest", "https://www.pinterest.com/"),
} satisfies Readonly<Record<string, App>>;
export type AppId = keyof typeof KNOWN_APPS;
export const APPS: Readonly<Record<AppId, App>> = KNOWN_APPS;
export const APP_IDS = Object.keys(APPS) as ReadonlyArray<AppId>;
/** Whether the page of a view keeps its sign-in away from the profile agents use. */
export const isPrivateView = (view: View | undefined): boolean =>
  view?.kind === "app"
    ? APPS[view.app].isPrivate === true
    : view?.kind === "web" && view.isPrivate === true;
/** The browser profile of private pages. */
export const SOCIAL_PROFILE = "captains-social";
/** Whether an address belongs to the app itself, not to some site it linked to. */
export const isAppPage = (app: AppId, address: string): boolean => {
  if (!URL.canParse(address)) return false;
  const { url, alias = url } = APPS[app];
  const { origin } = new URL(address);
  return origin === new URL(url).origin || origin === new URL(alias).origin;
};

export const PAGES = {
  observatory: "Agents",
  calendar: "Calendar",
  news: "News",
  brain: "Brain",
} as const;
export type PageId = keyof typeof PAGES;
export const PAGE_IDS = Object.keys(PAGES) as ReadonlyArray<PageId>;

/** What a panel shows. An empty one lists what it can show. */
export type View =
  | { readonly kind: "empty" }
  | { readonly kind: "app"; readonly app: AppId; readonly url: string }
  /** `site` names the added link it was opened from, wherever that page has gone since. */
  | {
      readonly kind: "web";
      readonly url: string;
      readonly isPrivate?: boolean;
      readonly site?: string;
    }
  | { readonly kind: "page"; readonly page: PageId }
  /** `draftId` stays after the first message, so that the chat keeps its place on screen. */
  | {
      readonly kind: "thread";
      readonly environmentId: EnvironmentId;
      readonly threadId: ThreadId;
      readonly draftId?: DraftId;
    }
  | { readonly kind: "draft"; readonly draftId: DraftId };

export interface Workspace {
  readonly views: Readonly<Record<string, View>>;
  readonly layout: Layout | null;
  readonly minimized: ReadonlyArray<string>;
  readonly maximized: string | null;
  /** Panel ids, the one used last first. */
  readonly recent: ReadonlyArray<string>;
}
export const NO_WORKSPACE: Workspace = {
  views: {},
  layout: null,
  minimized: [],
  maximized: null,
  recent: [],
};

/** Where a new panel goes. Without a place, the largest panel is split. */
export type Place = Drop | { readonly kind: "anywhere"; readonly aspect: number };

export const isFull = ({ layout }: Workspace) => idsOf(layout).length >= MAX_PANELS;
export const focusedOf = ({ recent, layout, maximized }: Workspace): string | null => {
  const shown = idsOf(layout);
  return maximized ?? recent.find((id) => shown.includes(id)) ?? null;
};

export const sameView = (a: View, b: View): boolean => {
  if (a.kind === "app") return b.kind === "app" && a.app === b.app;
  if (a.kind === "page") return b.kind === "page" && a.page === b.page;
  if (a.kind === "thread")
    return b.kind === "thread" && a.threadId === b.threadId && a.environmentId === b.environmentId;
  if (a.kind === "draft") return b.kind === "draft" && a.draftId === b.draftId;
  if (a.kind !== "web" || b.kind !== "web") return false;
  return a.site || b.site ? a.site === b.site : a.url === b.url;
};
/** The panel that already shows this. Two chats of one thread would share one composer. */
export const panelOf = ({ views }: Workspace, view: View): string | null =>
  Object.keys(views).find((id) => sameView(views[id]!, view)) ?? null;

export const focusPanel = (workspace: Workspace, id: string): Workspace =>
  workspace.recent[0] === id
    ? workspace
    : { ...workspace, recent: [id, ...workspace.recent.filter((panel) => panel !== id)] };

export function minimizePanel(workspace: Workspace, id: string): Workspace {
  if (workspace.minimized.includes(id)) return workspace;
  return {
    ...workspace,
    layout: removePanel(workspace.layout, id),
    minimized: [...workspace.minimized, id],
    maximized: workspace.maximized === id ? null : workspace.maximized,
  };
}

/** Puts a panel that is not on screen into the layout. A full workspace makes room for it. */
function show(workspace: Workspace, id: string, place: Place): Workspace {
  let next = workspace;
  if (isFull(next)) {
    // "Onto" already names the panel to put away. Else it is the one left alone the longest.
    const shown = idsOf(next.layout);
    const oldest =
      shown.find((panel) => !next.recent.includes(panel)) ??
      next.recent.findLast((panel) => shown.includes(panel))!;
    const away = place.kind === "onto" ? place.id : oldest;
    next = {
      ...minimizePanel(next, away),
      layout: replacePanel(next.layout!, away, id),
    };
  } else {
    next = { ...next, layout: placed(next.layout, id, place) };
  }
  return focusPanel(
    { ...next, minimized: next.minimized.filter((panel) => panel !== id), maximized: null },
    id,
  );
}
function placed(layout: Layout | null, id: string, place: Place): Layout {
  if (layout === null) return id;
  switch (place.kind) {
    case "anywhere":
      return placeAnywhere(layout, id, place.aspect);
    case "edge":
      return placeAtEdge(layout, id, place.side);
    case "beside":
      return placeBeside(layout, id, place.id, place.side);
    case "onto":
      return placeBeside(layout, id, place.id, "right");
  }
}

export const addPanel = (workspace: Workspace, id: string, view: View, place: Place): Workspace =>
  show({ ...workspace, views: { ...workspace.views, [id]: view } }, id, place);

export function restorePanel(workspace: Workspace, id: string, aspect: number): Workspace {
  if (!workspace.minimized.includes(id))
    return focusPanel(
      workspace.maximized === null || workspace.maximized === id
        ? workspace
        : { ...workspace, maximized: null },
      id,
    );
  return show(workspace, id, { kind: "anywhere", aspect });
}

export function closePanel(workspace: Workspace, id: string): Workspace {
  const { [id]: _, ...views } = workspace.views;
  return {
    views,
    layout: removePanel(workspace.layout, id),
    minimized: workspace.minimized.filter((panel) => panel !== id),
    maximized: workspace.maximized === id ? null : workspace.maximized,
    recent: workspace.recent.filter((panel) => panel !== id),
  };
}

/** Moves a panel by drag: beside another, along an edge, or in place of another. */
export function movePanel(workspace: Workspace, id: string, drop: Drop): Workspace {
  if (workspace.layout === null || (drop.kind !== "edge" && drop.id === id)) return workspace;
  if (drop.kind === "onto")
    return { ...workspace, layout: swapPanels(workspace.layout, id, drop.id) };
  const rest = removePanel(workspace.layout, id);
  if (rest === null) return workspace;
  return { ...workspace, layout: placed(rest, id, drop) };
}

export const setView = (workspace: Workspace, id: string, view: View): Workspace =>
  id in workspace.views ? { ...workspace, views: { ...workspace.views, [id]: view } } : workspace;

export const arrangePanels = (workspace: Workspace, template: Template): Workspace => {
  const focused = focusedOf(workspace);
  const ids = idsOf(workspace.layout);
  // The panel in use becomes the main one.
  const ordered =
    template === "main" && focused ? [focused, ...ids.filter((id) => id !== focused)] : ids;
  return { ...workspace, layout: arrange(ordered, template), maximized: null };
};

export const SPLIT_SIDES = {
  right: "Chia sang phải",
  bottom: "Chia xuống dưới",
} as const satisfies Partial<Record<Side, string>>;

/** `text` as a web address, or null. An address without a scheme gets https. */
export function webUrlOf(text: string): string | null {
  const trimmed = text.trim();
  if (trimmed === "" || /\s/.test(trimmed)) return null;
  const hasScheme = /^https?:\/\//i.test(trimmed);
  if (!hasScheme && !/^(localhost|[^/:]+\.[a-z]{2,})(:\d+)?(\/|$)/i.test(trimmed)) return null;
  try {
    const scheme = /^(localhost|127\.)/i.test(trimmed) ? "http" : "https";
    return new URL(hasScheme ? trimmed : `${scheme}://${trimmed}`).href;
  } catch {
    return null;
  }
}

/**
 * The address to come back to after a restart. Sign-in pages and the fragment can hold one-time
 * codes, so they are never kept.
 */
export function urlToKeep(url: string): string | null {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
  if (/(^|[/_-])(auth|oauth2?|login|signin|sign-in|callback|sso)([/_-]|$)/i.test(parsed.pathname))
    return null;
  for (const key of parsed.searchParams.keys())
    if (/token|code|state|secret|signature|password|key/i.test(key)) return null;
  parsed.hash = "";
  parsed.username = "";
  parsed.password = "";
  return parsed.href;
}

const text = (value: unknown) => (typeof value === "string" && value !== "" ? value : null);

function readView(value: unknown): View | null {
  if (typeof value !== "object" || value === null) return null;
  const saved = value as Record<string, unknown>;
  const draftId = text(saved["draftId"]);
  switch (saved["kind"]) {
    case "empty":
      return { kind: "empty" };
    case "app": {
      const app = APP_IDS.find((id) => id === saved["app"]);
      if (!app) return null;
      const url = webUrlOf(text(saved["url"]) ?? "");
      // An app never comes back on some other site that it had linked to.
      return { kind: "app", app, url: url && isAppPage(app, url) ? url : APPS[app].url };
    }
    case "web": {
      const url = webUrlOf(text(saved["url"]) ?? "");
      const site = text(saved["site"]);
      return url === null
        ? null
        : {
            kind: "web",
            url,
            ...(saved["isPrivate"] === true ? { isPrivate: true } : {}),
            ...(site ? { site } : {}),
          };
    }
    case "page": {
      const page = PAGE_IDS.find((id) => id === saved["page"]);
      return page ? { kind: "page", page } : null;
    }
    case "thread": {
      const environmentId = text(saved["environmentId"]);
      const threadId = text(saved["threadId"]);
      return environmentId && threadId
        ? {
            kind: "thread",
            environmentId: EnvironmentId.make(environmentId),
            threadId: ThreadId.make(threadId),
          }
        : null;
    }
    case "draft":
      return draftId ? { kind: "draft", draftId: DraftId.make(draftId) } : null;
    default:
      return null;
  }
}

/** The workspace saved on this device. Anything unreadable is left out, never the whole of it. */
export function readWorkspace(value: unknown): Workspace {
  if (typeof value !== "object" || value === null) return NO_WORKSPACE;
  const saved = value as Record<string, unknown>;
  const views: Record<string, View> = {};
  if (typeof saved["views"] === "object" && saved["views"] !== null)
    for (const [id, entry] of Object.entries(saved["views"])) {
      const view = readView(entry);
      if (view) views[id] = view;
    }
  let layout = readLayout(saved["layout"]);
  const seen = new Set<string>();
  for (const id of idsOf(layout)) {
    if (!(id in views) || seen.has(id) || seen.size >= MAX_PANELS) layout = removePanel(layout, id);
    else seen.add(id);
  }
  const shown = idsOf(layout);
  // A panel that lost its place is still there, put away.
  const minimized = Object.keys(views).filter((id) => !shown.includes(id));
  const recent = Array.isArray(saved["recent"])
    ? [
        ...new Set(
          saved["recent"].filter((id): id is string => typeof id === "string" && id in views),
        ),
      ]
    : [];
  const maximized = shown.find((id) => id === saved["maximized"]) ?? null;
  return { views, layout, minimized, maximized, recent };
}
