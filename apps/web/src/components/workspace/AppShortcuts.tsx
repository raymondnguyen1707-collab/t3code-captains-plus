/* oxlint-disable t3code/no-untranslated-copy -- This page belongs to a personal fork and is Vietnamese by design. */
import { useLocation, useNavigate } from "@tanstack/react-router";

import { isElectron } from "~/env";
import { cn } from "~/lib/utils";
import { fitRow } from "../captains/fitRow.logic";
import { MoreButton } from "../captains/MoreButton";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import { useSidebar } from "../ui/sidebar";
import { MESSAGE_APP_IDS, MESSAGE_APPS, type MessageAppId } from "./messages.logic";
import { NO_MESSAGES, useMessages } from "./messagesStore";
import { AppIcon, MessageIcon } from "./ViewIcon";
import { APP_IDS, type AppId, APPS, focusedOf } from "./workspace.logic";
import { openApp, openMessages, useWorkspace } from "./workspaceStore";

const { row: ROW, more: MORE } = fitRow(APP_IDS);

/** The apps under the sidebar's tabs. Each opens as a panel of the workspace. */
export function AppShortcuts() {
  const navigate = useNavigate();
  const { isMobile, setOpenMobile } = useSidebar();
  const isOnWorkspace = useLocation({
    select: ({ pathname }) => /^\/workspace\/?$/.test(pathname),
  });
  const used = useWorkspace((state) => {
    const id = focusedOf(state);
    const view = id === null ? undefined : state.views[id];
    return view?.kind === "app" ? view.app : null;
  });
  const isOpenApp = (app: AppId) => isOnWorkspace && used === app;
  const show = (app: AppId) => {
    if (isMobile) setOpenMobile(false);
    openApp(app);
    void navigate({ to: "/workspace" });
  };
  return (
    <nav aria-label="App" className="flex gap-0.5">
      {ROW.map((app) => {
        const isOpen = isOpenApp(app);
        return (
          <SharedTooltipTrigger
            key={app}
            side="bottom"
            label={`Mở ${APPS[app].name} trong Workspace`}
            render={
              <button
                type="button"
                aria-label={APPS[app].name}
                aria-current={isOpen ? "page" : undefined}
                onClick={() => show(app)}
                className={cn(
                  "flex h-8 min-w-0 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-transparent px-1.5 text-sidebar-muted-foreground text-xs outline-none hover:bg-sidebar-row-hover hover:text-sidebar-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
                  isOpen && "border-primary/40 bg-primary/12 text-sidebar-foreground",
                )}
              >
                <AppIcon app={app} />
                <span className="hidden min-w-0 truncate @min-[30rem]:inline">
                  {APPS[app].name}
                </span>
              </button>
            }
          />
        );
      })}
      <MoreButton
        label="App khác"
        items={MORE.map((app) => ({
          key: app,
          label: APPS[app].name,
          icon: <AppIcon app={app} />,
          isOpen: isOpenApp(app),
          onOpen: () => show(app),
        }))}
      />
    </nav>
  );
}

/** The message apps. Each shows how much is unread, also while its page is off screen. */
export function MessageShortcuts() {
  const navigate = useNavigate();
  const isOnWorkspace = useLocation({
    select: ({ pathname }) => /^\/workspace\/?$/.test(pathname),
  });
  const used = useWorkspace((state) => {
    const id = focusedOf(state);
    const view = id === null ? undefined : state.views[id];
    return view?.kind === "messages" ? view.app : null;
  });
  // Their pages need the desktop app.
  if (!isElectron) return null;
  return (
    <nav aria-label="Tin nhắn" className="flex gap-0.5">
      {MESSAGE_APP_IDS.map((app) => (
        <MessageShortcut
          key={app}
          app={app}
          isOpen={isOnWorkspace && used === app}
          onOpen={() => {
            openMessages(app);
            void navigate({ to: "/workspace" });
          }}
        />
      ))}
    </nav>
  );
}

function MessageShortcut(props: {
  readonly app: MessageAppId;
  readonly isOpen: boolean;
  readonly onOpen: () => void;
}) {
  const { app, isOpen } = props;
  const { name } = MESSAGE_APPS[app];
  const { unread, isNew } = useMessages((state) => state[app] ?? NO_MESSAGES);
  const isOn = useWorkspace(({ views }) =>
    Object.values(views).some((view) => view.kind === "messages" && view.app === app),
  );
  const news = unread > 0 ? `${unread} tin chưa đọc` : isNew ? "có tin mới" : null;
  const label = news ? `${name}, ${news}` : name;
  return (
    <SharedTooltipTrigger
      side="bottom"
      label={isOn ? label : `Nối ${name}`}
      render={
        <button
          type="button"
          aria-label={label}
          aria-current={isOpen ? "page" : undefined}
          onClick={props.onOpen}
          className={cn(
            "flex h-8 min-w-0 flex-1 cursor-pointer items-center justify-center rounded-lg border border-transparent px-1.5 outline-none hover:bg-sidebar-row-hover focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
            isOpen && "border-primary/40 bg-primary/12",
          )}
        >
          <span className="relative">
            <MessageIcon app={app} className={cn(!isOn && "opacity-50 grayscale")} />
            {news ? (
              <span
                aria-hidden
                className={cn(
                  "absolute rounded-full bg-destructive text-white",
                  unread > 0
                    ? "-top-2 left-2 min-w-4 px-1 text-center font-medium text-3xs leading-4 tabular-nums"
                    : "-top-0.5 -right-0.5 size-2",
                )}
              >
                {unread > 99 ? "99+" : unread > 0 ? unread : null}
              </span>
            ) : null}
          </span>
        </button>
      }
    />
  );
}
