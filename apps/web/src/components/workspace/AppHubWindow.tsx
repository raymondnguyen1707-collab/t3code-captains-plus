/* oxlint-disable t3code/no-untranslated-copy -- This page belongs to a personal fork and is Vietnamese by design. */
import { ExternalLinkIcon, HouseIcon, PowerIcon, XIcon } from "lucide-react";
import { type KeyboardEvent as ReactKeyboardEvent, useEffect } from "react";

import { BrowserSurfaceSlot } from "~/browser/BrowserSurfaceSlot";
import { previewBridge } from "~/components/preview/previewBridge";
import { isElectron } from "~/env";
import { cn } from "~/lib/utils";
import { Button } from "../ui/button";
import { hubPanelId } from "./appHub.logic";
import {
  hideAppHub,
  showHubApp,
  unloadHubApp,
  useAppHub,
  useHubApps,
  type HubApp,
} from "./appHubStore";
import { GroupedAppIcon } from "./AppShortcuts";
import { HUB_SIZE, sizeWithin } from "./messages.logic";
import { useSize } from "./messagesStore";
import { SizeHandle, useRoom } from "./MessagesWindow";
import { focusWebPage } from "./WorkspaceWebHost";
import { tabIdOf, useTabs } from "./workspaceStore";

/**
 * One popup over whatever is on screen, with the apps of one group on the left and the real page of
 * one of them on the right. Closing it leaves the pages running.
 */
export function AppHubWindow() {
  const isOpen = useAppHub((state) => state.isOpen);
  return isElectron && isOpen ? <OpenHub /> : null;
}

function OpenHub() {
  const apps = useHubApps();
  const selected = useAppHub((state) => state.selected);
  const pages = useAppHub((state) => state.pages);
  const room = useRoom();
  const dragged = useSize((state) => state.size);
  const size = sizeWithin(dragged ?? HUB_SIZE, room);
  const shown = apps.find((app) => app.key === selected);

  const onKeyDown = (event: ReactKeyboardEvent) => {
    if (event.key === "Escape") return hideAppHub();
    if (!(event.metaKey || event.ctrlKey) || !/^[1-9]$/.test(event.key)) return;
    const app = apps[Number(event.key) - 1];
    if (!app) return;
    event.preventDefault();
    event.stopPropagation();
    showHubApp(app);
  };

  return (
    <section
      role="dialog"
      aria-modal="false"
      aria-label="PATI Hub"
      tabIndex={-1}
      onKeyDown={onKeyDown}
      // Under the page itself, which is drawn over it, and over the panels of T3.
      className="@container fixed top-[calc(var(--workspace-controls-top)+var(--workspace-topbar-height)+0.75rem)] right-3 z-31 outline-none"
      style={size}
    >
      <div className="dropdown-glass flex size-full flex-col overflow-hidden rounded-2xl shadow-2xl">
        <header className="flex h-12 shrink-0 items-center gap-2 border-b px-3">
          <span className="shrink-0 font-semibold text-sm">PATI Hub</span>
          <span className="truncate text-3xs text-muted-foreground">
            {apps.length} app · {pages.length} đang chạy
          </span>
          <span className="flex-1" />
          <Button
            variant="ghost-muted"
            size="icon-xs"
            aria-label="Đóng, trang vẫn chạy"
            onClick={hideAppHub}
          >
            <XIcon />
          </Button>
        </header>
        <div className="flex min-h-0 flex-1">
          <nav
            aria-label="App PATI"
            className="flex w-48 shrink-0 flex-col gap-0.5 overflow-y-auto border-r p-2 @max-3xl:w-13"
          >
            {apps.map((app) => (
              <button
                key={app.key}
                type="button"
                aria-label={app.name}
                aria-current={app.key === selected ? "page" : undefined}
                onClick={() => showHubApp(app)}
                className={cn(
                  "flex h-9 shrink-0 cursor-pointer items-center gap-2 rounded-lg px-2 text-left text-sm outline-none hover:bg-sidebar-row-hover focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
                  app.key === selected && "bg-primary/12 font-medium",
                )}
              >
                <GroupedAppIcon app={app.entry} />
                <span className="min-w-0 flex-1 truncate @max-3xl:hidden">{app.name}</span>
                {pages.some((page) => page.key === app.key) ? (
                  <span
                    aria-hidden
                    className="size-1.5 shrink-0 rounded-full bg-success @max-3xl:hidden"
                  />
                ) : null}
              </button>
            ))}
          </nav>
          <div className="flex min-w-0 flex-1 flex-col">
            {shown ? (
              <HubPage
                key={shown.key}
                app={shown}
                isRunning={pages.some((page) => page.key === shown.key)}
              />
            ) : (
              <p className="m-auto p-4 text-center text-muted-foreground text-sm">
                Chọn một app ở cột bên trái.
              </p>
            )}
          </div>
        </div>
      </div>
      {(["x", "y", "both"] as const).map((edge) => (
        <SizeHandle key={edge} edge={edge} />
      ))}
    </section>
  );
}

function HubPage({ app, isRunning }: { readonly app: HubApp; readonly isRunning: boolean }) {
  const panelId = hubPanelId(app.key);
  const hasFailed = useTabs((tabs) => tabs[panelId]?.navStatus.kind === "LoadFailed");
  const goHome = () => void previewBridge?.navigate(tabIdOf(panelId), app.url);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- the page is outside React's tree of this window, and takes the keyboard so that the user can type at once
  useEffect(() => focusWebPage(panelId), [panelId]);
  return (
    <>
      <div className="flex h-11 shrink-0 items-center gap-2 border-b px-3">
        <span className="min-w-0 flex-1 truncate font-medium text-sm">{app.name}</span>
        <Button
          variant="ghost-muted"
          size="icon-xs"
          aria-label="Về trang đầu"
          disabled={!isRunning}
          onClick={goHome}
        >
          <HouseIcon />
        </Button>
        <Button
          variant="ghost-muted"
          size="icon-xs"
          aria-label="Mở bằng trình duyệt"
          onClick={() => void window.desktopBridge?.openExternal(app.url)}
        >
          <ExternalLinkIcon />
        </Button>
        <Button
          variant="ghost-muted"
          size="icon-xs"
          aria-label="Tắt trang"
          disabled={!isRunning}
          onClick={() => unloadHubApp(app.key)}
        >
          <PowerIcon />
        </Button>
      </div>
      <div className="relative flex min-h-0 flex-1">
        {isRunning ? (
          <BrowserSurfaceSlot
            tabId={tabIdOf(panelId)}
            visible={!hasFailed}
            cornerRadius={0}
            className="min-h-0 flex-1"
          />
        ) : null}
        {!isRunning || hasFailed ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-4 text-center">
            <p className="text-muted-foreground text-sm">
              {isRunning ? `Không tải được ${app.name}.` : `${app.name} đang tắt.`}
            </p>
            <Button
              size="sm"
              variant="outline"
              onClick={isRunning ? goHome : () => showHubApp(app)}
            >
              {isRunning ? "Thử lại" : "Mở"}
            </Button>
          </div>
        ) : null}
      </div>
    </>
  );
}
