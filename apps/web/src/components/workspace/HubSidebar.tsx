/* oxlint-disable t3code/no-untranslated-copy -- This page belongs to a personal fork and is Vietnamese by design. */
import { ArchiveIcon, InboxIcon, MailIcon, PinIcon, PlusIcon } from "lucide-react";
import { Fragment, type ReactNode, useState } from "react";
import { useShallow } from "zustand/react/shallow";

import { cn } from "~/lib/utils";
import { Popover, PopoverPopup, PopoverTrigger } from "../ui/popover";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import { toggleApp } from "./appGroups.logic";
import { useAppGroups } from "./appGroupsStore";
import type { InboxView } from "./inbox.logic";
import { useUnread } from "./inboxStore";
import {
  type AccountId,
  accountName,
  accountsOf,
  MESSAGE_APP_IDS,
  MESSAGE_APPS,
  type MessageAppId,
  messagePanelId,
} from "./messages.logic";
import {
  addAccount,
  showInbox,
  showMessages,
  useAccounts,
  useConnected,
  useMessageWindow,
} from "./messagesStore";
import { useAppsElsewhere } from "./messagesSync";
import { MessageIcon } from "./ViewIcon";
import { useTabs } from "./workspaceStore";

export const badge = (count: number) => (count > 99 ? "99+" : count);

/** The apps the hub lists, in the user's own order, each with its accounts. */
export function useHubAccounts() {
  const { groups } = useAppGroups();
  const accounts = useAccounts();
  const connected = useConnected();
  return groups.flatMap((group) =>
    group.apps.flatMap((entry) => {
      if (entry.kind !== "messages") return [];
      const own = accountsOf(entry.app, accounts);
      const isListed =
        !entry.isHidden || own.length > 1 || own.some((account) => connected.includes(account));
      return isListed ? [{ app: entry.app, accounts: own }] : [];
    }),
  );
}

export type AccountStatus = "off" | "failed" | "elsewhere" | "running";
export const STATUS: Readonly<Record<AccountStatus, { label: string; dot: string }>> = {
  running: { label: "Đang chạy", dot: "bg-success" },
  elsewhere: { label: "Đang ở cửa sổ khác", dot: "bg-warning" },
  failed: { label: "Không tải được", dot: "bg-destructive" },
  off: { label: "Chưa nối", dot: "bg-muted-foreground/40" },
};
/** What T3 knows of each account's page. It cannot tell whether the user is signed in there. */
export function useAccountStatus(): (account: AccountId) => AccountStatus {
  const connected = useConnected();
  const elsewhere = useAppsElsewhere();
  const failed = useTabs(
    useShallow((tabs) =>
      connected.filter((account) => tabs[messagePanelId(account)]?.navStatus.kind === "LoadFailed"),
    ),
  );
  return (account) => {
    if (!connected.includes(account)) return "off";
    if (elsewhere[account] !== undefined) return "elsewhere";
    return failed.includes(account) ? "failed" : "running";
  };
}

/** The common inbox, then every account. Narrow, it keeps only the icons. */
export function HubSidebar(props: {
  readonly view: InboxView;
  readonly onView: (view: InboxView) => void;
}) {
  const shown = useMessageWindow((state) => state.app);
  const platforms = useHubAccounts();
  const accounts = useAccounts();
  const { byApp, counts, total } = useUnread();
  const statusOf = useAccountStatus();

  const view = (of: InboxView, label: string, icon: ReactNode, count = 0) => (
    <Row
      icon={icon}
      label={label}
      count={count}
      isShown={shown === null && props.view === of}
      onClick={() => {
        props.onView(of);
        showInbox();
      }}
    />
  );

  return (
    <nav
      aria-label="Hộp chung và tài khoản"
      className="flex w-56 shrink-0 flex-col gap-px overflow-y-auto border-r bg-muted/30 p-1.5 @max-3xl:w-13"
    >
      <Heading>Hộp chung</Heading>
      {view("all", "Tin mới", <InboxIcon className="size-4" />, total)}
      {view("unread", "Chưa đọc", <MailIcon className="size-4" />)}
      {view("pinned", "Đã ghim", <PinIcon className="size-4" />)}
      {view("archived", "Lưu trữ", <ArchiveIcon className="size-4" />)}
      {platforms.map(({ app, accounts: own }) => (
        <Fragment key={app}>
          <Heading>{MESSAGE_APPS[app].name}</Heading>
          {own.map((account) => {
            const status = statusOf(account);
            const name = accountName(account, accounts);
            const unread = byApp.get(account) ?? 0;
            return (
              <Row
                key={account}
                icon={
                  <MessageIcon
                    app={app}
                    className={cn("size-4.5", status === "off" && "opacity-50 grayscale")}
                  />
                }
                label={name}
                hint={`${MESSAGE_APPS[app].name} · ${name} · ${STATUS[status].label}`}
                count={unread}
                isNew={counts[account]?.isNew === true}
                dot={STATUS[status].dot}
                isShown={shown === account}
                onClick={() => showMessages(account)}
              />
            );
          })}
        </Fragment>
      ))}
      <AddAccount />
    </nav>
  );
}

const Heading = ({ children }: { readonly children: ReactNode }) => (
  <p className="shrink-0 truncate px-2 pt-2.5 pb-1 font-medium text-3xs text-muted-foreground uppercase tracking-wide @max-3xl:mx-2 @max-3xl:my-1.5 @max-3xl:h-px @max-3xl:bg-border @max-3xl:p-0 @max-3xl:text-transparent">
    {children}
  </p>
);

const ROW =
  "relative flex h-8 w-full shrink-0 cursor-pointer items-center gap-2 rounded-lg px-2 text-left text-sm outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset @max-3xl:justify-center";

function Row(props: {
  readonly icon: ReactNode;
  readonly label: string;
  readonly hint?: string;
  readonly count: number;
  readonly isNew?: boolean;
  readonly dot?: string;
  readonly isShown: boolean;
  readonly onClick: () => void;
}) {
  const hasNews = props.count > 0 || props.isNew === true;
  const button = (
    <button
      type="button"
      aria-current={props.isShown ? "page" : undefined}
      aria-label={props.count > 0 ? `${props.label}, ${props.count} chưa đọc` : props.label}
      onClick={props.onClick}
      className={cn(ROW, props.isShown && "bg-primary/12 font-medium")}
    >
      {props.icon}
      <span className="min-w-0 flex-1 truncate @max-3xl:hidden">{props.label}</span>
      {hasNews ? (
        <span
          aria-hidden
          className={cn(
            "rounded-full bg-primary text-primary-foreground @max-3xl:absolute @max-3xl:top-0 @max-3xl:right-0",
            props.count > 0
              ? "min-w-4 px-1 text-center font-medium text-3xs leading-4 tabular-nums"
              : "size-2",
          )}
        >
          {props.count > 0 ? badge(props.count) : null}
        </span>
      ) : null}
      {props.dot ? (
        <span
          aria-hidden
          className={cn(
            "size-1.5 shrink-0 rounded-full @max-3xl:absolute @max-3xl:right-1 @max-3xl:bottom-1",
            props.dot,
          )}
        />
      ) : null}
    </button>
  );
  // Narrow, the icon is all that shows.
  return (
    <SharedTooltipTrigger
      side="right"
      label={props.hint ?? props.label}
      render={<span className="flex shrink-0" />}
    >
      {button}
    </SharedTooltipTrigger>
  );
}

/** Connects an app, or adds one more account to it. */
function AddAccount() {
  const [isOpen, setOpen] = useState(false);
  const { groups, change } = useAppGroups();
  const connected = useConnected();
  const entries = groups.flatMap((group) =>
    group.apps.flatMap((entry) => (entry.kind === "messages" ? [entry] : [])),
  );
  const add = (app: MessageAppId) => {
    const entry = entries.find((other) => other.app === app);
    if (entry?.isHidden) change((state) => toggleApp(state, entry.key, entry.isExtra === true));
    addAccount(app);
    setOpen(false);
  };
  return (
    <Popover open={isOpen} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <button
            type="button"
            aria-label="Thêm tài khoản"
            className={cn(ROW, "mt-2 text-muted-foreground")}
          />
        }
      >
        <PlusIcon className="size-4" />
        <span className="min-w-0 flex-1 truncate @max-3xl:hidden">Thêm tài khoản</span>
      </PopoverTrigger>
      <PopoverPopup side="right" align="end" className="w-64">
        <div className="flex flex-col gap-0.5">
          {MESSAGE_APP_IDS.map((app) => (
            <button
              key={app}
              type="button"
              className={cn(ROW, "@max-3xl:justify-start")}
              onClick={() => add(app)}
            >
              <MessageIcon app={app} />
              <span className="min-w-0 flex-1 truncate">{MESSAGE_APPS[app].name}</span>
              <span className="text-3xs text-muted-foreground">
                {connected.includes(app) ? "thêm tài khoản" : "nối"}
              </span>
            </button>
          ))}
        </div>
      </PopoverPopup>
    </Popover>
  );
}
