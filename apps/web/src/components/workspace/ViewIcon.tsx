import {
  BrainIcon,
  CalendarDaysIcon,
  GlobeIcon,
  LayoutGridIcon,
  type LucideIcon,
  MessagesSquareIcon,
  NetworkIcon,
  NewspaperIcon,
} from "lucide-react";

import { cn } from "~/lib/utils";
import discord from "./icons/discord.svg";
import facebook from "./icons/facebook.svg";
import googlechat from "./icons/googlechat.svg";
import instagram from "./icons/instagram.svg";
import linkedin from "./icons/linkedin.svg";
import messenger from "./icons/messenger.svg";
import microsoftteams from "./icons/microsoftteams.svg";
import pinterest from "./icons/pinterest.svg";
import reddit from "./icons/reddit.svg";
import threads from "./icons/threads.svg";
import tiktok from "./icons/tiktok.svg";
import youtube from "./icons/youtube.svg";
import chatgpt from "./icons/chatgpt.svg";
import notebooklm from "./icons/notebooklm.svg";
import x from "./icons/x.png";
import slack from "./icons/slack.png";
import telegram from "./icons/telegram.png";
import whatsapp from "./icons/whatsapp.png";
import zalo from "./icons/zalo.png";
import type { MessageAppId } from "./messages.logic";
import type { AppId, PageId, View } from "./workspace.logic";

const APP_ICONS: Readonly<Record<AppId, string>> = {
  chatgpt,
  notebooklm,
  x,
  facebook,
  instagram,
  tiktok,
  youtube,
  threads,
  linkedin,
  reddit,
  pinterest,
};
const PAGE_ICONS: Readonly<Record<PageId, LucideIcon>> = {
  observatory: NetworkIcon,
  calendar: CalendarDaysIcon,
  news: NewspaperIcon,
  brain: BrainIcon,
};

const MESSAGE_ICONS: Readonly<Record<MessageAppId, string>> = {
  whatsapp,
  telegram,
  zalo,
  slack,
  messenger,
  instagram,
  discord,
  googlechat,
  microsoftteams,
  xchat: x,
  tiktokdm: tiktok,
};

export function MessageIcon(props: {
  readonly app: MessageAppId;
  readonly className?: string | undefined;
}) {
  return <Picture src={MESSAGE_ICONS[props.app]} className={props.className} />;
}

/** An added site has no icon of its own here: its first letter stands for it. */
export function LinkIcon(props: {
  readonly name: string;
  readonly className?: string | undefined;
}) {
  return (
    <span
      aria-hidden
      className={cn(
        "flex size-4 shrink-0 items-center justify-center rounded-sm bg-muted-foreground/25 font-medium text-3xs uppercase",
        props.className,
      )}
    >
      {Array.from(props.name)[0]}
    </span>
  );
}

export function AppIcon({
  app,
  className,
}: {
  readonly app: AppId;
  readonly className?: string | undefined;
}) {
  return <Picture src={APP_ICONS[app]} className={className} />;
}

function Picture({
  src,
  className,
}: {
  readonly src: string;
  readonly className?: string | undefined;
}) {
  return (
    <img
      src={src}
      alt=""
      draggable={false}
      className={cn("size-4 shrink-0 rounded-sm", className)}
    />
  );
}

export function PageIcon({
  page,
  className,
}: {
  readonly page: PageId;
  readonly className?: string;
}) {
  const Icon = PAGE_ICONS[page];
  return <Icon aria-hidden className={cn("size-4 shrink-0 text-muted-foreground", className)} />;
}

export function ViewIcon({
  view,
  className,
}: {
  readonly view: View;
  readonly className?: string;
}) {
  if (view.kind === "app") return <AppIcon app={view.app} {...(className ? { className } : {})} />;
  if (view.kind === "page")
    return <PageIcon page={view.page} {...(className ? { className } : {})} />;
  const Icon =
    view.kind === "web" ? GlobeIcon : view.kind === "empty" ? LayoutGridIcon : MessagesSquareIcon;
  return <Icon aria-hidden className={cn("size-4 shrink-0 text-muted-foreground", className)} />;
}
