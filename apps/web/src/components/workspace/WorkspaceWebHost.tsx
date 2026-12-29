import { useAtomValue } from "@effect/atom-react";
import type { EnvironmentId } from "@t3tools/contracts";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { useShallow } from "zustand/react/shallow";

import { acquireDesktopTab, type AcquiredDesktopTab } from "~/browser/desktopTabLifetime";
import {
  resolveBrowserSurfacePanelRect,
  useBrowserSurfaceStore,
} from "~/browser/browserSurfaceStore";
import { useBrowserDefaults } from "~/browser/browserDefaults";
import { usePreviewWebviewConfig } from "~/browser/previewWebviewConfigState";
import {
  INITIAL_WEBVIEW_CRASH_RECOVERY_STATE,
  planWebviewCrashRecovery,
} from "~/browser/webviewCrashRecovery";
import { previewBridge } from "~/components/preview/previewBridge";
import { isElectron } from "~/env";
import { useClientSettingsHydrated } from "~/hooks/useSettings";
import { primaryEnvironmentIdAtom } from "~/state/primaryEnvironment";
import { useThreadContextDragGhost } from "../chat/threadContextDrag";
import { useMacWork } from "../companion/companion";
import { hubPanelId, isHubPanel } from "./appHub.logic";
import { useAppHub } from "./appHubStore";
import { hearNotice, recount } from "./inboxStore";
import {
  type AccountId,
  accountProfile,
  appOf,
  INSTALL_HOOK,
  isMessagePanel,
  MESSAGE_APPS,
  messagePanelId,
  NEXT_NOTICES,
  type Notice,
  pressNotice,
  readNotices,
} from "./messages.logic";
import { REFUSE_STUCK_PASSKEYS } from "./passkeys.logic";
import { alertUser, markSeen, noteNotice, noteTitle, showMessages } from "./messagesStore";
import { useAppsHere } from "./messagesSync";
import { isPrivateView, SOCIAL_PROFILE, type View } from "./workspace.logic";
import {
  focus,
  open,
  panelIdOf,
  setTab,
  tabIdOf,
  useAwake,
  usePointerBusy,
  useWorkspace,
} from "./workspaceStore";

type Webview = HTMLElementTagNameMap["webview"] & {
  readonly executeJavaScript: (code: string) => Promise<unknown>;
  readonly capturePage: () => Promise<{
    readonly isEmpty: () => boolean;
    readonly resize: (size: { readonly width: number }) => { readonly toDataURL: () => string };
  }>;
};

/**
 * The web pages of the workspace. They live outside the router, because Electron reloads a page
 * that moves in the document: here they keep running while the user is in a thread. They use the
 * browser profile that threads use, so one sign-in counts for both.
 */
export function WorkspaceWebHost() {
  const environmentId = useAtomValue(primaryEnvironmentIdAtom);
  const isHydrated = useClientSettingsHydrated();
  const { profileId } = useBrowserDefaults();
  const awake = useAwake();
  const pages = useWorkspace(
    useShallow((state) => Object.keys(state.views).filter((id) => urlOf(state.views[id]) !== null)),
  );
  const running = useAppsHere();
  const hubPages = useAppHub((state) => state.pages);
  const privatePages = useWorkspace(
    useShallow((state) => Object.keys(state.views).filter((id) => isPrivateView(state.views[id]))),
  );

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- the desktop reports page titles, addresses and opened links through its bridge
  useEffect(() => {
    if (!previewBridge) return;
    const stops = [
      previewBridge.onStateChange((tabId, state) => {
        const panelId = panelIdOf(tabId);
        if (panelId !== null) setTab(panelId, state);
      }),
      previewBridge.onOpenLink(({ tabId, url }) => {
        const panelId = panelIdOf(tabId);
        if (panelId === null) return;
        // The workspace may be off screen while he reads a conversation or uses the hub.
        if (isMessagePanel(panelId) || isHubPanel(panelId)) window.desktopBridge?.openExternal(url);
        else {
          // A link from a private page, a sign-in among them, stays in the same profile.
          const view = useWorkspace.getState().views[panelId];
          if (view) open({ kind: "web", url, ...(isPrivateView(view) ? { isPrivate: true } : {}) });
        }
      }),
    ];
    return () => {
      for (const stop of stops) stop();
    };
  }, []);

  if (!isElectron || !isHydrated || environmentId === null) return null;
  return (
    <div className="contents" data-workspace-web-host>
      {/* A fixed order: a page that moves in the document reloads. */}
      {pages
        .filter((id) => awake.includes(id))
        .toSorted()
        .map((id) => (
          <WebPage
            // A page keeps the profile it attached with, so a change of profile is a new page.
            key={`${id}:${privatePages.includes(id)}`}
            app={null}
            panelId={id}
            environmentId={environmentId}
            profileId={privatePages.includes(id) ? SOCIAL_PROFILE : profileId}
          />
        ))}
      {/* The hub's pages stay in the order they were opened in. */}
      {hubPages.map((page) => (
        <WebPage
          key={page.key}
          app={null}
          panelId={hubPanelId(page.key)}
          url={page.url}
          environmentId={environmentId}
          profileId={page.isPrivate ? SOCIAL_PROFILE : profileId}
        />
      ))}
      {/* Message apps run from the start, on screen or not. */}
      {running.toSorted().map((app) => (
        <WebPage
          key={app}
          app={app}
          panelId={messagePanelId(app)}
          environmentId={environmentId}
          profileId={accountProfile(app)}
        />
      ))}
    </div>
  );
}

function WebPage(props: {
  readonly app: AccountId | null;
  readonly panelId: string;
  readonly environmentId: EnvironmentId;
  readonly profileId: string;
  /** The address of a hub page, which lies over the panels like a message app. */
  readonly url?: string;
}) {
  const { app, panelId } = props;
  const isOverPanels = app !== null || props.url !== undefined;
  const startUrl = () =>
    props.url ??
    (app ? MESSAGE_APPS[appOf(app)].url : urlOf(useWorkspace.getState().views[panelId])) ??
    "about:blank";
  const tabId = tabIdOf(panelId);
  // Both are fixed when the page attaches, so later changes wait for the next start.
  const [profileId] = useState(props.profileId);
  const [firstUrl] = useState(startUrl);
  const [generation, setGeneration] = useState({ count: 0, url: firstUrl });
  const config = usePreviewWebviewConfig(props.environmentId, profileId);
  const webviewRef = useRef<Webview | null>(null);
  const leaseRef = useRef<AcquiredDesktopTab | null>(null);
  const crashes = useRef(INITIAL_WEBVIEW_CRASH_RECOVERY_STATE);
  const isBusy = usePointerBusy((state) => state.isBusy);
  const isDragging = useThreadContextDragGhost() !== null;
  const isMacWorking = useMacWork((state) => state.running > 0);
  const { rect, isVisible, radius } = useBrowserSurfaceStore(
    useShallow((state) => ({
      rect: resolveBrowserSurfacePanelRect(state.byTabId, tabId),
      isVisible: state.byTabId[tabId]?.visible ?? false,
      radius: state.byTabId[tabId]?.cornerRadius ?? 0,
    })),
  );

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- leases the desktop's side of this page while the panel exists
  useEffect(() => {
    const lease = acquireDesktopTab(tabId);
    leaseRef.current = lease;
    return () => {
      leaseRef.current = null;
      lease.release();
    };
  }, [tabId]);

  const isWatched = () =>
    isVisible && document.visibilityState === "visible" && document.hasFocus();
  const onNotice = useEffectEvent((notice: Notice) => {
    if (app === null) return;
    const isSeen = isWatched();
    noteNotice(app, isSeen);
    hearNotice(app, notice, isSeen, webviewRef.current);
    if (isSeen) return;
    alertUser(app, {
      ...notice,
      onPress: () => {
        showMessages(app);
        // The page opens the conversation itself.
        void webviewRef.current?.executeJavaScript(pressNotice(notice.id)).catch(() => undefined);
      },
    });
  });
  const onTitle = useEffectEvent((title: string) => {
    if (app === null) return;
    noteTitle(app, title, () => {
      if (isWatched()) return;
      alertUser(app, { title: "", body: "Có tin nhắn mới", onPress: () => showMessages(app) });
    });
  });
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- a message app the user looks at has nothing new, also when they come back to the window
  useEffect(() => {
    if (app === null || !isVisible) return;
    const seen = () => {
      if (document.hasFocus()) markSeen(app);
    };
    seen();
    window.addEventListener("focus", seen);
    return () => window.removeEventListener("focus", seen);
  }, [app, isVisible]);

  const reload = useEffectEvent(() =>
    setGeneration(({ count }) => ({ count: count + 1, url: startUrl() })),
  );
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- registers the page with the desktop, which gives it history, popups and a context menu, and brings it back after a crash
  useEffect(() => {
    const webview = webviewRef.current;
    const bridge = previewBridge;
    if (!webview || !bridge || config === null) return;
    let isOver = false;
    let isRegistered = false;
    let timer: number | null = null;
    const register = async () => {
      try {
        await leaseRef.current?.ready;
        if (isOver) return;
        const contentsId = webview.getWebContentsId();
        if (!Number.isInteger(contentsId) || contentsId <= 0) return;
        await bridge.registerWebview(tabId, contentsId);
        isRegistered = true;
      } catch {
        // Not attached yet: did-attach and dom-ready try again.
      }
    };
    const recover = () => {
      if (isOver || timer !== null) return;
      const plan = planWebviewCrashRecovery(crashes.current, Date.now());
      if (!plan) return;
      crashes.current = plan.state;
      timer = window.setTimeout(reload, plan.delayMs);
    };
    // Presses in the page never reach this document. Open menus close on this one.
    const pressed = () => {
      if (app === null) focus(panelId);
      webview.dispatchEvent(
        new PointerEvent("pointerdown", { bubbles: true, pointerType: "mouse" }),
      );
    };
    const onMessage = (event: Event) => {
      if ((event as Event & { channel?: string }).channel === "preview:pointer-down") pressed();
    };
    const onAttach = () => void register();
    // One reader for each document: a new page ends the old one.
    let reader = 0;
    const listen = async () => {
      if (app === null) return;
      const own = (reader += 1);
      try {
        await webview.executeJavaScript(INSTALL_HOOK);
        while (!isOver && own === reader) {
          const notices = readNotices(await webview.executeJavaScript(NEXT_NOTICES));
          if (isOver || own !== reader) return;
          for (const notice of notices) onNotice(notice);
        }
      } catch {
        // The page went away. The next one starts its own reader.
      }
    };
    const onReady = () => {
      void webview.executeJavaScript(REFUSE_STUCK_PASSKEYS).catch(() => undefined);
      if (app !== null) recount(app);
      void listen();
    };
    const onTitleChange = (event: Event) =>
      onTitle((event as Event & { title?: string }).title ?? "");
    const stop = bridge.onStateChange((changed, state) => {
      if (changed !== tabId || !isRegistered || state.webContentsId !== null) return;
      isRegistered = false;
      recover();
    });
    webview.addEventListener("did-attach", onAttach);
    webview.addEventListener("dom-ready", onAttach);
    webview.addEventListener("dom-ready", onReady);
    webview.addEventListener("page-title-updated", onTitleChange);
    webview.addEventListener("render-process-gone", recover);
    webview.addEventListener("focus", pressed);
    webview.addEventListener("ipc-message", onMessage);
    onAttach();
    return () => {
      isOver = true;
      if (timer !== null) window.clearTimeout(timer);
      stop();
      webview.removeEventListener("did-attach", onAttach);
      webview.removeEventListener("dom-ready", onAttach);
      webview.removeEventListener("dom-ready", onReady);
      webview.removeEventListener("page-title-updated", onTitleChange);
      webview.removeEventListener("render-process-gone", recover);
      webview.removeEventListener("focus", pressed);
      webview.removeEventListener("ipc-message", onMessage);
    };
  }, [
    app,
    config,
    panelId,
    tabId,
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- a crash puts a new element in place, which needs its own listeners
    generation,
  ]);

  if (config === null) return null;
  // OpenDive looks at the screen, and conversations are not for it.
  const isShown = isVisible && rect !== null && !(app !== null && isMacWorking);
  return (
    <div
      className="fixed overflow-hidden bg-background"
      data-workspace-web={panelId}
      aria-hidden={isShown ? undefined : true}
      style={{
        // A hidden page keeps its size, so it does not lay out again when it comes back.
        left: isShown ? rect.x : -100_000,
        top: isShown ? rect.y : -100_000,
        width: rect?.width ?? 1024,
        height: rect?.height ?? 768,
        borderRadius: `0 0 ${radius}px ${radius}px`,
        // A message or hub app is in a window over the panels.
        zIndex: isShown ? (isOverPanels ? 32 : 30) : -1,
        visibility: isShown ? "visible" : "hidden",
        pointerEvents: isShown && !isBusy && !isDragging ? "auto" : "none",
      }}
    >
      <webview
        key={generation.count}
        ref={(node: HTMLElement | null) => {
          webviewRef.current = node as Webview | null;
        }}
        // Electron reads this at attachment, and React drops boolean values of unknown attributes.
        {...({ allowpopups: "true" } as unknown as { readonly allowpopups?: boolean })}
        src={generation.url}
        partition={config.partition}
        webpreferences={config.webPreferences}
        {...(config.preloadUrl ? { preload: config.preloadUrl } : {})}
        className="flex size-full bg-background"
      />
    </div>
  );
}

/** The address a web panel starts at, or null when the panel is not a web page. */
const urlOf = (view: View | undefined): string | null =>
  view?.kind === "app" || view?.kind === "web" ? view.url : null;

const webviewOf = (panelId: string) =>
  document.querySelector<Webview>(`[data-workspace-web="${CSS.escape(panelId)}"] webview`);

/** Moves the keyboard into the page of a panel. */
export const focusWebPage = (panelId: string) => webviewOf(panelId)?.focus();

/** A small picture of a page on screen, in memory only. Null when there is none to take. */
export async function snapshotWebPage(panelId: string) {
  try {
    const image = await webviewOf(panelId)?.capturePage();
    return !image || image.isEmpty() ? null : image.resize({ width: 360 }).toDataURL();
  } catch {
    // The page is not attached, or went away.
    return null;
  }
}
