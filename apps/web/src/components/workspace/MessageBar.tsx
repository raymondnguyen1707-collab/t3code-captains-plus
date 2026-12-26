/* oxlint-disable t3code/no-untranslated-copy -- This page belongs to a personal fork and is Vietnamese by design. */
import { isElectron } from "~/env";
import { useOwnerWindow } from "~/lib/ownerWindow";
import { cn } from "~/lib/utils";
import { Button } from "../ui/button";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import { Toggle } from "../ui/toggle";
import { AddApps } from "./AddApps";
import { useAppGroups } from "./appGroupsStore";
import { MESSAGE_APPS, type MessageAppId } from "./messages.logic";
import {
  hideMessages,
  NO_MESSAGES,
  showMessages,
  useConnected,
  useMessages,
  useMessageWindow,
} from "./messagesStore";
import { useAppsElsewhere } from "./messagesSync";
import { MessageIcon } from "./ViewIcon";

/** The pages of the apps need the desktop app, and live in an app window. */
export function useHasMessageBar() {
  return useOwnerWindow() === window && isElectron;
}

/** The message apps in the top bar. Each shows how much is unread, also while its page is off screen. */
export function MessageBar({ className }: { readonly className?: string }) {
  const shown = useMessageWindow((state) => state.app);
  const apps = useAppGroups().groups.flatMap((group) =>
    group.apps.flatMap((app) => (app.kind === "messages" && !app.isHidden ? [app.app] : [])),
  );
  if (!useHasMessageBar()) return null;
  return (
    <nav
      aria-label="Tin nhắn"
      className={cn("flex shrink-0 items-center gap-0.5 [-webkit-app-region:no-drag]", className)}
    >
      <AddApps
        category="Messaging"
        trigger={
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label="Thêm app nhắn tin"
            className="[-webkit-app-region:no-drag]"
          />
        }
      />
      {apps.map((app) => (
        <MessageToggle key={app} app={app} isOpen={shown === app} />
      ))}
    </nav>
  );
}

function MessageToggle({ app, isOpen }: { readonly app: MessageAppId; readonly isOpen: boolean }) {
  const { name } = MESSAGE_APPS[app];
  const { unread, isNew } = useMessages((state) => state[app] ?? NO_MESSAGES);
  const isOn = useConnected((connected) => connected.includes(app));
  const isElsewhere = useAppsElsewhere((windows) => windows[app] !== undefined);
  const news = unread > 0 ? `${unread} tin chưa đọc` : isNew ? "có tin mới" : null;
  const label = news ? `${name}, ${news}` : name;
  return (
    <SharedTooltipTrigger
      side="bottom"
      label={
        !isOn
          ? `Nối ${name}`
          : isElsewhere
            ? `${label} · đang ở cửa sổ khác, bấm để chuyển về đây`
            : label
      }
      render={<span className="flex shrink-0" />}
    >
      <Toggle
        variant="ghost"
        size="sm"
        className="shrink-0 [-webkit-app-region:no-drag]"
        aria-label={label}
        pressed={isOpen}
        onPressedChange={(pressed) => (pressed ? showMessages(app) : hideMessages())}
      >
        <MessageIcon app={app} className={cn(!isOn && "opacity-50 grayscale")} />
        {news ? (
          <span
            aria-hidden
            className={cn(
              "absolute rounded-full bg-destructive text-white",
              unread > 0
                ? "-top-1 left-3.5 min-w-4 px-1 text-center font-medium text-3xs leading-4 tabular-nums"
                : "top-0.5 right-0.5 size-2",
            )}
          >
            {unread > 99 ? "99+" : unread > 0 ? unread : null}
          </span>
        ) : null}
      </Toggle>
    </SharedTooltipTrigger>
  );
}
