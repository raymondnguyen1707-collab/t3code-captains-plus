/* oxlint-disable t3code/no-untranslated-copy -- This page belongs to a personal fork and is Vietnamese by design. */
import {
  BellIcon,
  BellOffIcon,
  EllipsisIcon,
  ExternalLinkIcon,
  RotateCwIcon,
  UnplugIcon,
  XIcon,
} from "lucide-react";

import { BrowserSurfaceSlot } from "~/browser/BrowserSurfaceSlot";
import { previewBridge } from "~/components/preview/previewBridge";
import { isElectron } from "~/env";
import { Button } from "../ui/button";
import { Menu, MenuItem, MenuPopup, MenuSeparator, MenuTrigger } from "../ui/menu";
import { MESSAGE_APPS, type MessageAppId, messagePanelId } from "./messages.logic";
import { disconnect, hideMessages, toggleMuted, useMessageWindow, useMuted } from "./messagesStore";
import { MessageIcon } from "./ViewIcon";
import { tabIdOf, useTabs } from "./workspaceStore";

/** A message app over whatever is on screen. Closing it leaves its page running. */
export function MessagesWindow() {
  const app = useMessageWindow((state) => state.app);
  return isElectron && app !== null ? <OpenWindow key={app} app={app} /> : null;
}

function OpenWindow({ app }: { readonly app: MessageAppId }) {
  const { name, url } = MESSAGE_APPS[app];
  const panelId = messagePanelId(app);
  const isMuted = useMuted((muted) => muted.includes(app));
  const hasFailed = useTabs((tabs) => tabs[panelId]?.navStatus.kind === "LoadFailed");
  const reload = () => void previewBridge?.navigate(tabIdOf(panelId), url);
  return (
    <section
      aria-label={`Tin nhắn ${name}`}
      onKeyDown={(event) => {
        if (event.key === "Escape") hideMessages();
      }}
      // Under the page itself, which is drawn over it, and over the panels of T3.
      // It leaves the sidebar free, which switches between the apps.
      className="fixed right-4 bottom-4 z-31 flex h-[min(46rem,calc(100dvh-5rem))] w-[min(58rem,calc(100vw-20rem))] flex-col overflow-hidden rounded-xl border bg-background shadow-2xl"
    >
      <header className="flex h-10 shrink-0 items-center gap-2 border-b px-3">
        <MessageIcon app={app} />
        <h2 className="min-w-0 flex-1 truncate font-medium text-sm">{name}</h2>
        <Menu>
          <MenuTrigger
            render={
              <Button variant="ghost-muted" size="icon-xs" aria-label={`Tuỳ chọn cho ${name}`} />
            }
          >
            <EllipsisIcon />
          </MenuTrigger>
          <MenuPopup align="end">
            <MenuItem onClick={reload}>
              <RotateCwIcon />
              Tải lại
            </MenuItem>
            <MenuItem onClick={() => void window.desktopBridge?.openExternal(url)}>
              <ExternalLinkIcon />
              Mở bằng trình duyệt
            </MenuItem>
            <MenuSeparator />
            <MenuItem onClick={() => toggleMuted(app)}>
              {isMuted ? <BellIcon /> : <BellOffIcon />}
              {isMuted ? "Bật thông báo" : "Tắt thông báo"}
            </MenuItem>
            <MenuItem onClick={() => disconnect(app)}>
              <UnplugIcon />
              Ngừng nhận tin
            </MenuItem>
          </MenuPopup>
        </Menu>
        <Button
          variant="ghost-muted"
          size="icon-xs"
          aria-label="Đóng, vẫn nhận tin"
          onClick={hideMessages}
        >
          <XIcon />
        </Button>
      </header>
      <div className="relative flex min-h-0 flex-1">
        <BrowserSurfaceSlot
          tabId={tabIdOf(panelId)}
          visible={!hasFailed}
          cornerRadius={11}
          className="min-h-0 flex-1"
        />
        {hasFailed ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-4 text-center">
            <p className="text-muted-foreground text-sm">Không tải được {name}.</p>
            <Button size="sm" variant="outline" onClick={reload}>
              Thử lại
            </Button>
          </div>
        ) : null}
      </div>
    </section>
  );
}
