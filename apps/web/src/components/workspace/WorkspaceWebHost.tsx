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

type Webview = HTMLElementTagNameMap["webview"];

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
    useShallow((state) =>
      Object.keys(state.views).filter((id) => {
        const { kind } = state.views[id]!;
        return kind === "app" || kind === "web";
      }),
    ),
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
        if (panelIdOf(tabId) !== null) open({ kind: "web", url });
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
          <WebPage key={id} panelId={id} environmentId={environmentId} profileId={profileId} />
        ))}
    </div>
  );
}

function WebPage(props: {
  readonly panelId: string;
  readonly environmentId: EnvironmentId;
  readonly profileId: string;
}) {
  const { panelId } = props;
  const tabId = tabIdOf(panelId);
  // Both are fixed when the page attaches, so later changes wait for the next start.
  const [profileId] = useState(props.profileId);
  const [firstUrl] = useState(() => urlOf(panelId));
  const [generation, setGeneration] = useState({ count: 0, url: firstUrl });
  const config = usePreviewWebviewConfig(props.environmentId, profileId);
  const webviewRef = useRef<Webview | null>(null);
  const leaseRef = useRef<AcquiredDesktopTab | null>(null);
  const crashes = useRef(INITIAL_WEBVIEW_CRASH_RECOVERY_STATE);
  const isBusy = usePointerBusy((state) => state.isBusy);
  const isDragging = useThreadContextDragGhost() !== null;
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

  const reload = useEffectEvent(() =>
    setGeneration(({ count }) => ({ count: count + 1, url: urlOf(panelId) })),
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
      focus(panelId);
      webview.dispatchEvent(
        new PointerEvent("pointerdown", { bubbles: true, pointerType: "mouse" }),
      );
    };
    const onMessage = (event: Event) => {
      if ((event as Event & { channel?: string }).channel === "preview:pointer-down") pressed();
    };
    const onAttach = () => void register();
    const stop = bridge.onStateChange((changed, state) => {
      if (changed !== tabId || !isRegistered || state.webContentsId !== null) return;
      isRegistered = false;
      recover();
    });
    webview.addEventListener("did-attach", onAttach);
    webview.addEventListener("dom-ready", onAttach);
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
      webview.removeEventListener("render-process-gone", recover);
      webview.removeEventListener("focus", pressed);
      webview.removeEventListener("ipc-message", onMessage);
    };
  }, [
    config,
    panelId,
    tabId,
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- a crash puts a new element in place, which needs its own listeners
    generation,
  ]);

  if (config === null) return null;
  const isShown = isVisible && rect !== null;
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
        zIndex: isShown ? 30 : -1,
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

function urlOf(panelId: string): string {
  const view = useWorkspace.getState().views[panelId];
  return view?.kind === "app" || view?.kind === "web" ? view.url : "about:blank";
}

/** Moves the keyboard into the page of a panel. */
export const focusWebPage = (panelId: string) =>
  document
    .querySelector<HTMLElement>(`[data-workspace-web="${CSS.escape(panelId)}"] webview`)
    ?.focus();
