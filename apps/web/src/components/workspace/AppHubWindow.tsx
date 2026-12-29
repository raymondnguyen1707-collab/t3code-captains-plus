/* oxlint-disable t3code/no-untranslated-copy -- This page belongs to a personal fork and is Vietnamese by design. */
import { useNavigate } from "@tanstack/react-router";
import { PlusIcon, SearchIcon, XIcon } from "lucide-react";
import { type KeyboardEvent as ReactKeyboardEvent, useEffect, useEffectEvent, useRef } from "react";

import { isElectron } from "~/env";
import { cn } from "~/lib/utils";
import { Button } from "../ui/button";
import { Kbd } from "../ui/kbd";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import { hubGuestKey, sectionsOf } from "./appHub.logic";
import { HubMark } from "./appHubMark";
import {
  hideAppHub,
  setHubFinding,
  showHubApp,
  showHubHome,
  useAppHub,
  useHubApps,
} from "./appHubStore";
import { GroupedAppIcon } from "./AppShortcuts";
import { HubFinder } from "./HubFinder";
import { HubHome } from "./HubHome";
import { HubPane } from "./HubPane";
import { HUB_SIZE, sizeWithin } from "./messages.logic";
import { useSize } from "./messagesStore";
import { SizeHandle, useRoom } from "./MessagesWindow";

function Hint(props: { readonly label: string; readonly children: React.ReactNode }) {
  return (
    <SharedTooltipTrigger side="right" label={props.label} render={<span className="flex" />}>
      {props.children}
    </SharedTooltipTrigger>
  );
}

const RAIL_BUTTON =
  "relative flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-xl outline-none hover:bg-sidebar-row-hover focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset";

/**
 * One popup over whatever is on screen: a first page with every app of one group, and the real page
 * of one of them, or two side by side. Closing it leaves the pages running.
 */
export function AppHubWindow() {
  const isOpen = useAppHub((state) => state.isOpen);
  return isElectron && isOpen ? <OpenHub /> : null;
}

function OpenHub() {
  const apps = useHubApps();
  const sections = sectionsOf(apps);
  const ordered = sections.flatMap((section) => section.apps);
  const shownKey = useAppHub((state) => state.shown);
  const besideKey = useAppHub((state) => state.beside);
  const isFinding = useAppHub((state) => state.isFinding);
  const pages = useAppHub((state) => state.pages);
  const room = useRoom();
  const dragged = useSize((state) => state.size);
  const size = sizeWithin(dragged ?? HUB_SIZE, room);
  const navigate = useNavigate();
  const root = useRef<HTMLElement>(null);
  const shown = apps.find((app) => app.key === shownKey);
  const beside = shown ? apps.find((app) => app.key === besideKey) : undefined;
  const isRunning = (key: string) => pages.some((page) => page.key === key);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- the keyboard follows what is shown, so that the shortcuts work at once
  useEffect(() => {
    if (shown === undefined && !isFinding) root.current?.focus();
  }, [shown, isFinding]);

  /** ⌘K and ⌘0–9. False when the popup has nothing on that key. */
  const runChord = (key: string) => {
    if (key === "k") setHubFinding(!isFinding);
    else if (key === "0") showHubHome();
    else {
      const app = /^[1-9]$/.test(key) ? ordered[Number(key) - 1] : undefined;
      if (!app) return false;
      showHubApp(app);
    }
    return true;
  };

  const onGuestAction = useEffectEvent((action: string) => {
    const key = hubGuestKey(action);
    if (key === null) return;
    // The page holds the keyboard until it is taken from it.
    (document.activeElement as HTMLElement | null)?.blur();
    root.current?.focus();
    runChord(key);
  });
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- hears the chords the desktop app hands back from a focused page
  useEffect(() => window.desktopBridge?.onMenuAction((action) => onGuestAction(action)), []);

  const onKeyDown = (event: ReactKeyboardEvent) => {
    // Menus live elsewhere in the document, and their keys are their own.
    if (!event.currentTarget.contains(event.target as Node)) return;
    const take = () => {
      event.preventDefault();
      event.stopPropagation();
    };
    if (event.key === "Escape") {
      take();
      return isFinding ? setHubFinding(false) : hideAppHub();
    }
    if (!(event.metaKey || event.ctrlKey) || event.shiftKey || event.altKey) return;
    if (runChord(event.key.toLowerCase())) take();
  };

  return (
    <section
      ref={root}
      role="dialog"
      aria-modal="false"
      aria-label="PATI Hub"
      tabIndex={-1}
      onKeyDown={onKeyDown}
      // Under the page itself, which is drawn over it, and over the panels of T3.
      className="@container fixed top-[calc(var(--workspace-controls-top)+var(--workspace-topbar-height)+0.75rem)] right-3 z-31 outline-none [-webkit-app-region:no-drag]"
      style={size}
    >
      <div className="dropdown-glass relative flex size-full overflow-hidden rounded-2xl shadow-2xl">
        <nav
          aria-label="App PATI"
          className="flex w-14 shrink-0 flex-col items-center gap-1 overflow-y-auto border-r py-2 scrollbar-gutter-both"
        >
          <Hint label="Trang chủ · ⌘0">
            <button
              type="button"
              aria-label="Trang chủ PATI Hub"
              aria-current={shown ? undefined : "page"}
              onClick={showHubHome}
              className={cn(RAIL_BUTTON, "size-10", !shown && "bg-primary/15")}
            >
              <HubMark className="size-8" />
            </button>
          </Hint>
          {sections.map(({ section, apps: inSection }) => (
            <div key={section.name} className="flex flex-col items-center gap-1">
              <span
                aria-label={section.name}
                className="mt-1 w-9 border-t pt-1 text-center font-semibold text-3xs text-muted-foreground tracking-wider"
              >
                {section.short}
              </span>
              {inSection.map((app) => {
                const number = ordered.indexOf(app) + 1;
                const isOn = app.key === shown?.key || app.key === beside?.key;
                return (
                  <Hint key={app.key} label={number <= 9 ? `${app.name} · ⌘${number}` : app.name}>
                    <button
                      type="button"
                      aria-label={app.name}
                      aria-current={isOn ? "page" : undefined}
                      onClick={() => showHubApp(app)}
                      className={cn(RAIL_BUTTON, isOn && "bg-primary/15 ring-1 ring-primary/40")}
                    >
                      <GroupedAppIcon app={app.entry} className="size-6" />
                      {isRunning(app.key) ? (
                        <span
                          aria-hidden
                          className="absolute right-0.5 bottom-0.5 size-2 rounded-full bg-success"
                        />
                      ) : null}
                    </button>
                  </Hint>
                );
              })}
            </div>
          ))}
          <button
            type="button"
            aria-label="Thêm, bớt app"
            onClick={() => {
              hideAppHub();
              void navigate({ to: "/settings/apps" });
            }}
            className={cn(RAIL_BUTTON, "mt-auto border border-dashed text-muted-foreground")}
          >
            <PlusIcon className="size-4" />
          </button>
        </nav>
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="flex h-12 shrink-0 items-center gap-2 border-b pr-2 pl-3">
            <span className="shrink-0 font-semibold text-sm">PATI Hub</span>
            <span className="truncate text-3xs text-muted-foreground @max-3xl:hidden">
              {apps.length} app · {pages.length} đang chạy
            </span>
            <span className="flex-1" />
            <button
              type="button"
              onClick={() => setHubFinding(true)}
              className="flex h-8 w-64 min-w-0 cursor-pointer items-center gap-2 rounded-lg border bg-foreground/3 px-2.5 text-muted-foreground text-xs outline-none hover:border-primary/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
            >
              <SearchIcon className="size-3.5 shrink-0" />
              <span className="min-w-0 flex-1 truncate text-left">Tìm app, trang đã ghim…</span>
              <Kbd>⌘K</Kbd>
            </button>
            <Button
              variant="ghost-muted"
              size="icon-xs"
              aria-label="Đóng, trang vẫn chạy"
              onClick={hideAppHub}
            >
              <XIcon />
            </Button>
          </header>
          {shown ? (
            <div className="flex min-h-0 flex-1">
              <HubPane
                key={shown.key}
                app={shown}
                apps={ordered}
                isRunning={isRunning(shown.key)}
                isSplit={beside !== undefined}
                isCovered={isFinding}
                takesKeyboard={!isFinding}
              />
              {beside ? (
                <>
                  <span aria-hidden className="w-0.5 shrink-0 bg-border" />
                  <HubPane
                    key={beside.key}
                    app={beside}
                    apps={ordered}
                    isRunning={isRunning(beside.key)}
                    isSplit
                    isCovered={isFinding}
                    takesKeyboard={false}
                  />
                </>
              ) : null}
            </div>
          ) : (
            <HubHome apps={apps} />
          )}
          <footer className="flex h-7 shrink-0 items-center gap-3 overflow-hidden whitespace-nowrap border-t px-3 text-3xs text-muted-foreground">
            <span>⌘K tìm</span>
            <span>⌘1–9 mở app</span>
            <span>⌘0 trang chủ</span>
            <span className="flex-1" />
            <span>esc đóng, trang vẫn chạy</span>
          </footer>
        </div>
        {isFinding ? <HubFinder apps={ordered} /> : null}
      </div>
      {(["x", "y", "both"] as const).map((edge) => (
        <SizeHandle key={edge} edge={edge} />
      ))}
    </section>
  );
}
