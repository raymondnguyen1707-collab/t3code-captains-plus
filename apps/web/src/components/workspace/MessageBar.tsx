/* oxlint-disable t3code/no-untranslated-copy -- This page belongs to a personal fork and is Vietnamese by design. */
import { LayoutGridIcon, MessageCircleIcon } from "lucide-react";

import { isElectron } from "~/env";
import { useOwnerWindow } from "~/lib/ownerWindow";
import { cn } from "~/lib/utils";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import { Toggle } from "../ui/toggle";
import { hideAppHub, showHubApp, useAppHub, useHubApps } from "./appHubStore";
import { useUnread } from "./inboxStore";
import { badge } from "./HubSidebar";
import { hideMessages, showInbox, useMessageWindow } from "./messagesStore";

/** The pages of the apps need the desktop app, and live in an app window. */
export function useHasMessageBar() {
  return useOwnerWindow() === window && isElectron;
}

/** The button of the app hub. It opens on the app last shown. */
function HubButton() {
  const apps = useHubApps();
  const isOpen = useAppHub((state) => state.isOpen);
  const selected = useAppHub((state) => state.selected);
  const app = apps.find(({ key }) => key === selected) ?? apps[0];
  if (!app) return null;
  return (
    <SharedTooltipTrigger
      side="bottom"
      label="PATI Hub"
      render={<span className="flex shrink-0 [-webkit-app-region:no-drag]" />}
    >
      <Toggle
        variant="ghost"
        size="sm"
        className="shrink-0 [-webkit-app-region:no-drag]"
        aria-label="PATI Hub"
        pressed={isOpen}
        onPressedChange={(pressed) => (pressed ? showHubApp(app) : hideAppHub())}
      >
        <LayoutGridIcon className="size-4" />
      </Toggle>
    </SharedTooltipTrigger>
  );
}

/** The buttons of the top bar for the two popups: the app hub and the messages. */
export function MessageBar({ className }: { readonly className?: string }) {
  const isOpen = useMessageWindow((state) => state.isOpen);
  const { total, counts } = useUnread();
  if (!useHasMessageBar()) return null;
  const hasNew = total > 0 || Object.values(counts).some((app) => app?.isNew);
  const label =
    total > 0 ? `Tin nhắn, ${total} chưa đọc` : hasNew ? "Tin nhắn, có tin mới" : "Tin nhắn";
  return (
    <span className={cn("flex shrink-0 items-center gap-1", className)}>
      <HubButton />
      <SharedTooltipTrigger
        side="bottom"
        label={label}
        render={<span className="flex shrink-0 [-webkit-app-region:no-drag]" />}
      >
        <Toggle
          variant="ghost"
          size="sm"
          className="relative shrink-0 [-webkit-app-region:no-drag]"
          aria-label={label}
          pressed={isOpen}
          onPressedChange={(pressed) => (pressed ? showInbox() : hideMessages())}
        >
          <MessageCircleIcon className="size-4" />
          {hasNew ? (
            <span
              aria-hidden
              className={cn(
                "absolute rounded-full bg-destructive text-white",
                total > 0
                  ? "-top-1 left-3.5 min-w-4 px-1 text-center font-medium text-3xs leading-4 tabular-nums"
                  : "top-0.5 right-0.5 size-2",
              )}
            >
              {total > 0 ? badge(total) : null}
            </span>
          ) : null}
        </Toggle>
      </SharedTooltipTrigger>
    </span>
  );
}
