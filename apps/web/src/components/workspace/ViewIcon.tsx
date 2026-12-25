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
import chatgpt from "./icons/chatgpt.svg";
import notebooklm from "./icons/notebooklm.svg";
import x from "./icons/x.png";
import type { AppId, PageId, View } from "./workspace.logic";

const APP_ICONS: Readonly<Record<AppId, string>> = {
  chatgpt,
  notebooklm,
  x,
};
const PAGE_ICONS: Readonly<Record<PageId, LucideIcon>> = {
  observatory: NetworkIcon,
  calendar: CalendarDaysIcon,
  news: NewspaperIcon,
  brain: BrainIcon,
};

export function AppIcon({ app, className }: { readonly app: AppId; readonly className?: string }) {
  return (
    <img
      src={APP_ICONS[app]}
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
