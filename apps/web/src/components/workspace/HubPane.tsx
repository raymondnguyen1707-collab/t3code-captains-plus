/* oxlint-disable t3code/no-untranslated-copy -- This page belongs to a personal fork and is Vietnamese by design. */
import { useNavigate } from "@tanstack/react-router";
import {
  BotIcon,
  Columns2Icon,
  CopyIcon,
  ExternalLinkIcon,
  HouseIcon,
  PinIcon,
  PinOffIcon,
  PowerIcon,
  XIcon,
} from "lucide-react";
import { useEffect } from "react";

import { BrowserSurfaceSlot } from "~/browser/BrowserSurfaceSlot";
import { previewBridge } from "~/components/preview/previewBridge";
import { cn } from "~/lib/utils";
import { Button } from "../ui/button";
import { Menu, MenuItem, MenuPopup, MenuTrigger } from "../ui/menu";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import { toastManager } from "../ui/toast";
import { hubPanelId, isPinned } from "./appHub.logic";
import {
  closeHubPane,
  hideAppHub,
  type ListedHubApp,
  setHubShot,
  showHubApp,
  splitHubApp,
  unloadHubApp,
  useHubPins,
} from "./appHubStore";
import { GroupedAppIcon } from "./AppShortcuts";
import { useHubPage } from "./useHubPage";
import { HandOverItems } from "./WorkspacePanel";
import { focusWebPage, snapshotWebPage } from "./WorkspaceWebHost";
import { tabIdOf } from "./workspaceStore";

/** After the page has drawn, and now and then while it stays on screen. */
const FIRST_SHOT_MS = 1_500;
const NEXT_SHOT_MS = 15_000;

function copyAddress(url: string) {
  void navigator.clipboard.writeText(url).then(
    () => toastManager.add({ type: "success", title: "Đã chép địa chỉ" }),
    () => toastManager.add({ type: "error", title: "Chưa chép được địa chỉ" }),
  );
}

/**
 * Left to itself the keyboard goes to the first button of the rail, with its hint open, once a menu
 * closes or a button is gone. The popup takes it, so that its keys still work.
 */
function keepKeyboard() {
  const popup = document.querySelector<HTMLElement>('[role="dialog"][aria-label="PATI Hub"]');
  window.requestAnimationFrame(() => popup?.focus());
  return false;
}

/** The bar and the real page of one app. */
export function HubPane(props: {
  readonly app: ListedHubApp;
  readonly apps: ReadonlyArray<ListedHubApp>;
  readonly isRunning: boolean;
  readonly isSplit: boolean;
  /** Something of the popup lies where the page is drawn. */
  readonly isCovered: boolean;
  /** Takes the keyboard when it comes on screen. */
  readonly takesKeyboard: boolean;
}) {
  const { app, apps, isRunning, isSplit, isCovered, takesKeyboard } = props;
  const panelId = hubPanelId(app.key);
  const page = useHubPage(app);
  const { pins, togglePin } = useHubPins();
  const navigate = useNavigate();
  const address = page.url ?? app.url;
  const isPagePinned = page.url !== null && isPinned(pins, app.key, page.url);
  const isDrawn = isRunning && !page.hasFailed && !isCovered;
  const goHome = () => void previewBridge?.navigate(tabIdOf(panelId), app.url);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- the page is outside React's tree of this window, and takes the keyboard so that the user can type at once
  useEffect(() => {
    if (takesKeyboard) focusWebPage(panelId);
  }, [panelId, takesKeyboard]);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- pictures the page on screen for the first page of the hub
  useEffect(() => {
    if (!isDrawn) return;
    const take = () =>
      void snapshotWebPage(panelId).then((shot) => {
        if (shot !== null) setHubShot(app.key, shot);
      });
    const first = window.setTimeout(take, FIRST_SHOT_MS);
    const next = window.setInterval(take, NEXT_SHOT_MS);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(next);
    };
  }, [app.key, isDrawn, panelId]);

  const hint = (label: string, control: React.ReactNode) => (
    <SharedTooltipTrigger side="bottom" label={label} render={<span className="flex shrink-0" />}>
      {control}
    </SharedTooltipTrigger>
  );
  const action = (label: string, icon: React.ReactNode, onClick: () => void, isDisabled = false) =>
    hint(
      label,
      <Button
        variant="ghost-muted"
        size="icon-xs"
        aria-label={label}
        disabled={isDisabled}
        onClick={onClick}
      >
        {icon}
      </Button>,
    );

  return (
    <div className="flex min-w-0 flex-1 flex-col">
      <div className="flex h-11 shrink-0 items-center gap-1 border-b pr-2 pl-3">
        <GroupedAppIcon app={app.entry} className="size-5" />
        <span className="ml-1 min-w-0 flex-1 truncate font-medium text-sm">{app.name}</span>
        {action("Về trang đầu của app", <HouseIcon />, goHome, !isRunning)}
        {action(
          isPagePinned ? "Bỏ ghim trang này" : "Ghim trang này",
          isPagePinned ? <PinOffIcon /> : <PinIcon />,
          () =>
            page.url !== null && togglePin({ appKey: app.key, title: page.title, url: page.url }),
          page.url === null,
        )}
        {/* Stays mounted after a split, so that its menu closes and says where focus goes. */}
        <span className={isSplit ? "hidden" : "contents"}>
          <Menu>
            {hint(
              "Chia đôi",
              <MenuTrigger
                render={<Button variant="ghost-muted" size="icon-xs" aria-label="Chia đôi" />}
              >
                <Columns2Icon />
              </MenuTrigger>,
            )}
            <MenuPopup align="end" finalFocus={keepKeyboard}>
              {apps
                .filter((other) => other.key !== app.key)
                .map((other) => (
                  <MenuItem key={other.key} onClick={() => splitHubApp(other)}>
                    <GroupedAppIcon app={other.entry} />
                    {other.name}
                  </MenuItem>
                ))}
            </MenuPopup>
          </Menu>
        </span>
        {isSplit ? null : (
          <>
            {action(
              "Mở bằng trình duyệt",
              <ExternalLinkIcon />,
              () => void window.desktopBridge?.openExternal(address),
            )}
            {action("Tắt trang", <PowerIcon />, () => unloadHubApp(app.key), !isRunning)}
          </>
        )}
        <Menu>
          {hint(
            app.isPrivate
              ? "Agent nhận địa chỉ trang, không dùng đăng nhập của anh"
              : "Gửi cho agent",
            <MenuTrigger
              render={
                <Button
                  size={isSplit ? "icon-xs" : "xs"}
                  variant={isSplit ? "ghost-muted" : "default"}
                  aria-label="Gửi cho agent"
                />
              }
            >
              <BotIcon />
              {isSplit ? null : <span className="@max-3xl:hidden">Gửi cho agent</span>}
            </MenuTrigger>,
          )}
          <MenuPopup align="end" finalFocus={keepKeyboard}>
            <HandOverItems
              page={{ title: page.title, url: address }}
              onThread={() => {
                hideAppHub();
                void navigate({ to: "/workspace" });
              }}
              onChosen={hideAppHub}
            />
            <MenuItem onClick={() => copyAddress(address)}>
              <CopyIcon />
              Chép địa chỉ trang
            </MenuItem>
          </MenuPopup>
        </Menu>
        {isSplit
          ? action("Bỏ khung này", <XIcon />, () => {
              keepKeyboard();
              closeHubPane(app.key);
            })
          : null}
      </div>
      <div className={cn("relative flex min-h-0 flex-1", isCovered && "invisible")}>
        {isRunning ? (
          <BrowserSurfaceSlot
            tabId={tabIdOf(panelId)}
            visible={isDrawn}
            cornerRadius={0}
            className="min-h-0 flex-1"
          />
        ) : null}
        {!isRunning || page.hasFailed ? (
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
    </div>
  );
}
