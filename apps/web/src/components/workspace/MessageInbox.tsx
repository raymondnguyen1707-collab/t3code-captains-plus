/* oxlint-disable t3code/no-untranslated-copy -- This page belongs to a personal fork and is Vietnamese by design. */
import { CheckCheckIcon, ChevronDownIcon, MailIcon, MailOpenIcon } from "lucide-react";
import { useState } from "react";
import { useShallow } from "zustand/react/shallow";

import { cn } from "~/lib/utils";
import { RelativeTime } from "../RelativeTime";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Menu, MenuPopup, MenuRadioGroup, MenuRadioItem, MenuTrigger } from "../ui/menu";
import { ToggleGroup, ToggleGroupItem } from "../ui/toggle-group";
import { toggleApp } from "./appGroups.logic";
import { useAppGroups } from "./appGroupsStore";
import { type Conversation, findConversations, unreadOf } from "./inbox.logic";
import { markAllRead, markRead, markRestRead, openConversation, useUnread } from "./inboxStore";
import { MESSAGE_APP_IDS, MESSAGE_APPS, type MessageAppId, messagePanelId } from "./messages.logic";
import { showMessages } from "./messagesStore";
import { MessageIcon } from "./ViewIcon";
import { useTabs } from "./workspaceStore";

/** Always listed, so that one which is not connected says so. */
const ALWAYS_LISTED: ReadonlyArray<MessageAppId> = [
  "whatsapp",
  "telegram",
  "messenger",
  "instagram",
];

export const badge = (count: number) => (count > 99 ? "99+" : count);

/** The first view of the popup: what came in on every app. */
export function MessageInbox() {
  const [query, setQuery] = useState("");
  const [isUnreadOnly, setUnreadOnly] = useState(false);
  const [chosen, setChosen] = useState<MessageAppId | null>(null);
  const { inbox, connected, counts, total } = useUnread();
  const { groups, change } = useAppGroups();
  const entries = groups.flatMap((group) =>
    group.apps.flatMap((entry) => (entry.kind === "messages" ? [entry] : [])),
  );
  const apps = MESSAGE_APP_IDS.filter(
    (app) =>
      ALWAYS_LISTED.includes(app) ||
      connected.includes(app) ||
      entries.some((entry) => entry.app === app && !entry.isHidden),
  );
  const failed = useTabs(
    useShallow((tabs) =>
      MESSAGE_APP_IDS.filter((app) => tabs[messagePanelId(app)]?.navStatus.kind === "LoadFailed"),
    ),
  );
  const isChosenOn = chosen === null || connected.includes(chosen);
  const conversations = findConversations(inbox, { query, isUnreadOnly, app: chosen });
  const unheard =
    query.trim() === ""
      ? apps.flatMap((app) => {
          const count = connected.includes(app)
            ? unreadOf(inbox, app, counts[app]?.unread ?? 0).unheard
            : 0;
          return count > 0 && (chosen === null || chosen === app) ? [{ app, count }] : [];
        })
      : [];
  const off = apps.filter((app) => !connected.includes(app));

  /** Adds its tab and opens it, to sign in. */
  const connect = (app: MessageAppId) => {
    const entry = entries.find((other) => other.app === app);
    if (entry?.isHidden) change((state) => toggleApp(state, entry.key, entry.isExtra === true));
    showMessages(app);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex shrink-0 flex-col gap-2 p-2">
        <Input
          size="sm"
          type="search"
          autoFocus
          aria-label="Tìm tin nhắn"
          placeholder="Tìm người gửi hoặc nội dung"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <div className="flex items-center gap-2">
          <ToggleGroup
            aria-label="Lọc theo trạng thái"
            value={[isUnreadOnly ? "unread" : "all"]}
            onValueChange={([value]) => {
              if (value) setUnreadOnly(value === "unread");
            }}
          >
            <ToggleGroupItem value="all">Tất cả</ToggleGroupItem>
            <ToggleGroupItem value="unread">Chưa đọc</ToggleGroupItem>
          </ToggleGroup>
          <Menu>
            <MenuTrigger
              render={<Button size="xs" variant="ghost-muted" aria-label="Lọc theo nền tảng" />}
            >
              {chosen === null ? "Mọi app" : MESSAGE_APPS[chosen].name}
              <ChevronDownIcon />
            </MenuTrigger>
            <MenuPopup align="start">
              <MenuRadioGroup
                value={chosen ?? "all"}
                onValueChange={(value) =>
                  setChosen(MESSAGE_APP_IDS.find((app) => app === value) ?? null)
                }
              >
                <MenuRadioItem value="all" closeOnClick>
                  Mọi app
                </MenuRadioItem>
                {apps.map((app) => (
                  <MenuRadioItem key={app} value={app} closeOnClick>
                    {MESSAGE_APPS[app].name}
                    {connected.includes(app) ? "" : " · chưa nối"}
                  </MenuRadioItem>
                ))}
              </MenuRadioGroup>
            </MenuPopup>
          </Menu>
          <span className="flex-1" />
          <Button
            variant="ghost-muted"
            size="icon-xs"
            aria-label="Đánh dấu tất cả đã đọc"
            title="Đánh dấu tất cả đã đọc"
            disabled={total === 0 || !isChosenOn}
            onClick={() => markAllRead(chosen === null ? connected : [chosen])}
          >
            <CheckCheckIcon />
          </Button>
        </div>
        {chosen === null ? null : (
          <div className="flex items-center gap-1.5 text-muted-foreground text-xs">
            <span
              aria-hidden
              className={cn(
                "size-1.5 shrink-0 rounded-full",
                !isChosenOn
                  ? "bg-muted-foreground/50"
                  : failed.includes(chosen)
                    ? "bg-destructive"
                    : "bg-success",
              )}
            />
            <span className="min-w-0 flex-1 truncate">
              {MESSAGE_APPS[chosen].name}
              {!isChosenOn ? " chưa nối" : failed.includes(chosen) ? " không tải được" : " đã nối"}
            </span>
            <Button
              size="xs"
              variant="outline"
              onClick={() => (isChosenOn ? showMessages(chosen) : connect(chosen))}
            >
              {isChosenOn ? "Mở" : "Nối"}
            </Button>
          </div>
        )}
      </div>
      <ul className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto border-t p-2">
        {unheard.map(({ app, count }) => (
          <Card
            key={app}
            avatar={<MessageIcon app={app} className="size-9 rounded-full" />}
            title={MESSAGE_APPS[app].name}
            text={`Còn ${count} chưa đọc, chưa có bản xem trước`}
            isUnread
            onOpen={() => showMessages(app)}
            onToggle={() => markRestRead(app, count)}
          />
        ))}
        {conversations.map((conversation) => (
          <Card
            key={`${conversation.app}\n${conversation.sender}`}
            avatar={<Sender conversation={conversation} />}
            title={conversation.sender}
            text={conversation.preview}
            at={conversation.at}
            count={conversation.unread}
            isUnread={conversation.unread > 0}
            onOpen={() => openConversation(conversation)}
            onToggle={() => markRead(conversation, conversation.unread > 0)}
          />
        ))}
        {unheard.length === 0 && conversations.length === 0 ? (
          <li className="px-3 py-8 text-center text-muted-foreground text-xs">
            {!isChosenOn
              ? "Nối app này để nhận tin nhắn."
              : connected.length === 0
                ? "Chưa nối app nhắn tin nào."
                : query.trim() !== ""
                  ? "Không tìm thấy tin nào."
                  : isUnreadOnly
                    ? "Không còn tin chưa đọc."
                    : "Chưa có tin mới từ lúc T3 nghe các app này."}
          </li>
        ) : null}
      </ul>
      <footer className="shrink-0 border-t px-3 py-2 text-3xs text-muted-foreground">
        {off.length > 0 && chosen === null ? (
          <p className="truncate">
            Chưa nối: {off.map((app) => MESSAGE_APPS[app].name).join(", ")}
          </p>
        ) : null}
        <p>Đánh dấu ở đây không gửi “đã xem” cho người gửi.</p>
      </footer>
    </div>
  );
}

function Sender({ conversation }: { readonly conversation: Conversation }) {
  const { app, sender, picture } = conversation;
  const [isBroken, setBroken] = useState(false);
  return (
    <span className="relative flex size-9 shrink-0">
      {picture && !isBroken ? (
        <img
          src={picture}
          alt=""
          referrerPolicy="no-referrer"
          onError={() => setBroken(true)}
          className="size-9 rounded-full object-cover"
        />
      ) : (
        <span
          aria-hidden
          className="flex size-9 items-center justify-center rounded-full bg-muted font-medium text-sm uppercase"
        >
          {Array.from(sender)[0]}
        </span>
      )}
      <MessageIcon app={app} className="absolute -right-0.5 -bottom-0.5 size-3.5" />
    </span>
  );
}

function Card(props: {
  readonly avatar: React.ReactNode;
  readonly title: string;
  readonly text: string;
  readonly at?: number;
  readonly count?: number;
  readonly isUnread: boolean;
  readonly onOpen: () => void;
  readonly onToggle: () => void;
}) {
  const action = props.isUnread ? "Đánh dấu đã đọc" : "Đánh dấu chưa đọc";
  return (
    <li
      className={cn(
        "relative flex shrink-0 items-start gap-2.5 rounded-xl border p-2.5",
        props.isUnread ? "border-primary/30 bg-primary/8" : "border-border/60 hover:bg-accent/40",
      )}
    >
      {props.avatar}
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline gap-1.5">
          <button
            type="button"
            onClick={props.onOpen}
            className={cn(
              "min-w-0 flex-1 cursor-pointer truncate text-start text-sm outline-none after:absolute after:inset-0 after:rounded-xl focus-visible:after:ring-2 focus-visible:after:ring-ring focus-visible:after:ring-inset",
              props.isUnread && "font-semibold",
            )}
          >
            {props.title}
          </button>
          {props.at === undefined ? null : (
            <span className="shrink-0 text-3xs text-muted-foreground">
              <RelativeTime timestamp={new Date(props.at).toISOString()} />
            </span>
          )}
        </div>
        <p
          className={cn(
            "line-clamp-2 break-words text-xs",
            props.isUnread ? "text-foreground/80" : "text-muted-foreground",
          )}
        >
          {props.text}
        </p>
      </div>
      <div className="flex shrink-0 flex-col items-center gap-1">
        <span
          aria-hidden
          className={cn(
            "flex h-4 min-w-4 items-center justify-center rounded-full text-3xs",
            (props.count ?? 0) > 1 && "bg-primary px-1 text-primary-foreground tabular-nums",
          )}
        >
          {(props.count ?? 0) > 1 ? (
            badge(props.count ?? 0)
          ) : props.isUnread ? (
            <span className="size-2 rounded-full bg-primary" />
          ) : null}
        </span>
        <span className="relative flex">
          <Button
            variant="ghost-muted"
            size="icon-xs"
            aria-label={`${action}: ${props.title}`}
            title={action}
            onClick={props.onToggle}
          >
            {props.isUnread ? <MailOpenIcon /> : <MailIcon />}
          </Button>
        </span>
      </div>
    </li>
  );
}
