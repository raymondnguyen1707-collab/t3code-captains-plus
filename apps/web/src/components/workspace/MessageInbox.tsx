/* oxlint-disable t3code/no-untranslated-copy -- This page belongs to a personal fork and is Vietnamese by design. */
import {
  ArchiveIcon,
  ArchiveRestoreIcon,
  CheckCheckIcon,
  ChevronDownIcon,
  MailIcon,
  MailOpenIcon,
  PinIcon,
  PinOffIcon,
} from "lucide-react";
import { type KeyboardEvent, type ReactNode, useState } from "react";

import { cn } from "~/lib/utils";
import { RelativeTime } from "../RelativeTime";
import { Button } from "../ui/button";
import { Menu, MenuPopup, MenuRadioGroup, MenuRadioItem, MenuTrigger } from "../ui/menu";
import { badge, useHubAccounts } from "./HubSidebar";
import { type Conversation, findConversations, type InboxView, unreadOf } from "./inbox.logic";
import {
  archive,
  markAllRead,
  markRead,
  markRestRead,
  openConversation,
  pin,
  useUnread,
} from "./inboxStore";
import { accountLabel, appOf, MESSAGE_APPS, type MessageAppId } from "./messages.logic";
import { showMessages, useAccounts } from "./messagesStore";
import { MessageIcon } from "./ViewIcon";

const TITLES: Readonly<Record<InboxView, string>> = {
  all: "Tin mới",
  unread: "Chưa đọc",
  pinned: "Đã ghim",
  archived: "Lưu trữ",
};
const EMPTY: Readonly<Record<InboxView, string>> = {
  all: "Chưa có tin mới từ lúc T3 nghe các app này.",
  unread: "Không còn tin chưa đọc.",
  pinned: "Chưa ghim cuộc trò chuyện nào.",
  archived: "Chưa lưu trữ cuộc trò chuyện nào.",
};

/** What came in on every account. */
export function MessageInbox(props: { readonly view: InboxView; readonly query: string }) {
  const { view, query } = props;
  const [platform, setPlatform] = useState<MessageAppId | null>(null);
  const { inbox, connected, counts, total } = useUnread();
  const accounts = useAccounts();
  const platforms = useHubAccounts();
  const chosen = connected.filter((account) => platform === null || appOf(account) === platform);
  const conversations = findConversations(inbox, { query, view, app: platform });
  // What an app counts as unread without having said what it is.
  const unheard =
    query.trim() === "" && (view === "all" || view === "unread")
      ? chosen.flatMap((account) => {
          const count = unreadOf(inbox, account, counts[account]?.unread ?? 0).unheard;
          return count > 0 ? [{ account, count }] : [];
        })
      : [];

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex h-11 shrink-0 items-center gap-2 border-b px-3">
        <h2 className="truncate font-medium text-sm">{TITLES[view]}</h2>
        <Menu>
          <MenuTrigger
            render={<Button size="xs" variant="ghost-muted" aria-label="Lọc theo nền tảng" />}
          >
            {platform === null ? "Mọi app" : MESSAGE_APPS[platform].name}
            <ChevronDownIcon />
          </MenuTrigger>
          <MenuPopup align="start">
            <MenuRadioGroup
              value={platform ?? "all"}
              onValueChange={(value) =>
                setPlatform(platforms.find(({ app }) => app === value)?.app ?? null)
              }
            >
              <MenuRadioItem value="all" closeOnClick>
                Mọi app
              </MenuRadioItem>
              {platforms.map(({ app }) => (
                <MenuRadioItem key={app} value={app} closeOnClick>
                  {MESSAGE_APPS[app].name}
                </MenuRadioItem>
              ))}
            </MenuRadioGroup>
          </MenuPopup>
        </Menu>
        <span className="flex-1" />
        <Button
          variant="ghost-muted"
          size="xs"
          disabled={total === 0 || chosen.length === 0}
          onClick={() => markAllRead(chosen)}
        >
          <CheckCheckIcon />
          Đọc hết
        </Button>
      </div>
      <ul className="mx-auto flex min-h-0 w-full max-w-3xl flex-1 flex-col gap-1.5 overflow-y-auto p-3">
        {unheard.map(({ account, count }) => (
          <Card
            key={account}
            avatar={<MessageIcon app={appOf(account)} className="size-9 rounded-full" />}
            title={accountLabel(account, accounts)}
            text={`Còn ${count} chưa đọc, chưa có bản xem trước`}
            isUnread
            onOpen={() => showMessages(account)}
            onRead={() => markRestRead(account, count)}
          />
        ))}
        {conversations.map((conversation) => (
          <Card
            key={`${conversation.app}\n${conversation.sender}`}
            avatar={<Sender conversation={conversation} />}
            title={conversation.sender}
            source={accountLabel(conversation.app, accounts)}
            text={conversation.preview}
            at={conversation.at}
            count={conversation.unread}
            isUnread={conversation.unread > 0}
            isPinned={conversation.isPinned === true}
            isArchived={conversation.isArchived === true}
            onOpen={() => openConversation(conversation)}
            onRead={() => markRead(conversation, conversation.unread > 0)}
            onPin={() => pin(conversation, !conversation.isPinned)}
            onArchive={() => archive(conversation, !conversation.isArchived)}
          />
        ))}
        {unheard.length === 0 && conversations.length === 0 ? (
          <li className="px-3 py-12 text-center text-muted-foreground text-sm">
            {connected.length === 0
              ? "Chưa nối tài khoản nào. Bấm “Thêm tài khoản” ở cột bên trái."
              : query.trim() !== ""
                ? "Không tìm thấy tin nào."
                : EMPTY[view]}
          </li>
        ) : null}
      </ul>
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
      <MessageIcon app={appOf(app)} className="absolute -right-0.5 -bottom-0.5 size-3.5" />
    </span>
  );
}

function Card(props: {
  readonly avatar: ReactNode;
  readonly title: string;
  readonly source?: string;
  readonly text: string;
  readonly at?: number;
  readonly count?: number;
  readonly isUnread: boolean;
  readonly isPinned?: boolean;
  readonly isArchived?: boolean;
  readonly onOpen: () => void;
  readonly onRead: () => void;
  readonly onPin?: () => void;
  readonly onArchive?: () => void;
}) {
  const readLabel = props.isUnread ? "Đánh dấu đã đọc" : "Đánh dấu chưa đọc";
  // Letters act on the card that has the keyboard.
  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    const act = { u: props.onRead, p: props.onPin, e: props.onArchive }[event.key.toLowerCase()];
    if (!act) return;
    event.preventDefault();
    event.stopPropagation();
    keepingKeyboard(event.currentTarget, act);
  };
  return (
    <li
      data-hub-item
      onKeyDown={onKeyDown}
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
            data-hub-card
            onClick={props.onOpen}
            className={cn(
              "min-w-0 cursor-pointer truncate text-start text-sm outline-none after:absolute after:inset-0 after:rounded-xl focus-visible:after:ring-2 focus-visible:after:ring-ring focus-visible:after:ring-inset",
              props.isUnread && "font-semibold",
            )}
          >
            {props.title}
          </button>
          {props.source ? (
            <span className="min-w-0 truncate text-3xs text-muted-foreground">{props.source}</span>
          ) : null}
          <span className="flex-1" />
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
      <div className="relative flex shrink-0 items-center gap-0.5">
        {(props.count ?? 0) > 1 ? (
          <span
            aria-hidden
            className="mr-1 min-w-4 rounded-full bg-primary px-1 text-center text-3xs text-primary-foreground leading-4 tabular-nums"
          >
            {badge(props.count ?? 0)}
          </span>
        ) : null}
        {props.onPin ? (
          <Action
            label={props.isPinned ? "Bỏ ghim" : "Ghim"}
            of={props.title}
            onClick={props.onPin}
          >
            {props.isPinned ? <PinOffIcon /> : <PinIcon />}
          </Action>
        ) : null}
        {props.onArchive ? (
          <Action
            label={props.isArchived ? "Bỏ lưu trữ" : "Lưu trữ"}
            of={props.title}
            onClick={props.onArchive}
          >
            {props.isArchived ? <ArchiveRestoreIcon /> : <ArchiveIcon />}
          </Action>
        ) : null}
        <Action label={readLabel} of={props.title} onClick={props.onRead}>
          {props.isUnread ? <MailOpenIcon /> : <MailIcon />}
        </Action>
      </div>
    </li>
  );
}

/**
 * Acting on a card can move it or take it away, and with it the keyboard. It goes back to the card,
 * or to its neighbour, or to the hub, so that the next letter still works.
 */
function keepingKeyboard(card: HTMLElement, act: () => void) {
  const near = [card, card.nextElementSibling, card.previousElementSibling];
  const hub = card.closest<HTMLElement>("[role=dialog]");
  act();
  requestAnimationFrame(() => {
    if (document.activeElement !== document.body) return;
    const next = near.find((item) => item?.isConnected);
    (next?.querySelector<HTMLElement>("[data-hub-card]") ?? hub)?.focus();
  });
}

function Action(props: {
  readonly label: string;
  readonly of: string;
  readonly onClick: () => void;
  readonly children: ReactNode;
}) {
  return (
    <Button
      variant="ghost-muted"
      size="icon-xs"
      aria-label={`${props.label}: ${props.of}`}
      title={props.label}
      onClick={(event) => {
        const card = event.currentTarget.closest<HTMLElement>("[data-hub-item]");
        if (card) keepingKeyboard(card, props.onClick);
      }}
    >
      {props.children}
    </Button>
  );
}
