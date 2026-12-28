import { useGT, useMessages, T } from "gt-react";
import { threadBotStatus } from "@t3tools/client-runtime/state/thread-status";
import { scopeProjectRef, scopeThreadRef } from "@t3tools/client-runtime/environment";
import type {
  EnvironmentProject,
  EnvironmentThreadShell,
} from "@t3tools/client-runtime/state/models";
import type {
  ContextMenuItem,
  EnvironmentId,
  ScopedProjectRef,
  ScopedThreadRef,
  ThreadGroup,
} from "@t3tools/contracts";
import { useLocation, useNavigate, useParams, useRouter } from "@tanstack/react-router";
import {
  CalendarClockIcon,
  CalendarDaysIcon,
  ChevronDownIcon,
  EllipsisIcon,
  InboxIcon,
  LayoutDashboardIcon,
  ListTodoIcon,
  type LucideIcon,
  MessagesSquareIcon,
  MicIcon,
  NetworkIcon,
  NewspaperIcon,
  BrainIcon,
  PlusIcon,
} from "lucide-react";
import {
  type CSSProperties,
  Fragment,
  type MouseEvent,
  type ReactNode,
  useEffect,
  useEffectEvent,
  useState,
} from "react";
import { create } from "zustand";

import { requestConfirmDialog } from "../../confirmDialog";
import { contextMenuSourceOf } from "../../contextMenuSource";
import { useNowMinute } from "../../hooks/useNowMinute";
import { readLocalApi } from "../../localApi";
import { groupIconColor } from "../../projectIconColors";
import { useUiStateStore } from "../../uiStateStore";
import { ProjectFavicon, ThreadGroupIcon } from "../ProjectFavicon";
import { resolveThreadLastVisitedAt } from "../Sidebar.logic";
import { RelativeTimeLabel } from "../sidebar/SidebarThreadRow";
import { toggleAssistant, useAssistantCall } from "../assistant/assistantStore";
import { entriesOf, nowAndNext } from "../myday/myday.logic";
import { useMyDay } from "../myday/mydayStore";
import { ThreadHoverCardTrigger } from "../ThreadHoverCard";
import { Menu, MenuItem, MenuPopup, MenuTrigger } from "../ui/menu";
import { Kbd } from "../ui/kbd";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import { useSidebar } from "../ui/sidebar";
import { cn, randomUUID } from "~/lib/utils";
import { CaptainCard, moodOf, nextRunLabel, PresenceBadge } from "./CaptainCard";
import { CaptainDialog, SectionDialog } from "./CaptainDialog";
import {
  activityOf,
  type Captain,
  captainAlias,
  captainGroup,
  type CaptainLook,
  openThreads,
  placeBefore,
  type Section,
  sectionKeyOf,
  sectionNameOf,
  type SectionSort,
  type SidebarPartition,
  threadKeyOf,
  threadPresence,
  urgentPresence,
  WORKING_KEY,
} from "./captains.logic";
import { fitRow } from "./fitRow.logic";
import { MoreButton } from "./MoreButton";
import { CustomizePanel, ROW_STYLES, SORTS, VIEWS } from "./CustomizePanel";
import { useAvengersLook } from "./portraits";
import { PixelAvatar } from "./PixelAvatar";
import { nextRun, routinesOf, useRoutines } from "./routines";
import { RoutinesDialog } from "./RoutinesDialog";
import {
  DROP,
  type Dragged,
  type DropTarget,
  SidebarDragGhost,
  startSidebarDrag,
  useDropHandler,
  useSidebarDrag,
} from "./sidebarDrag";
import { type ArrangedSidebar, type RowStyle, useSidebarOptions } from "./sidebarOptions";
import { type SidebarView, useSidebarView } from "./sidebarView";
import { LOOK_COLORS } from "./sprites";
import { AppShortcuts } from "../workspace/AppShortcuts";
import { useCaptainActions } from "./useCaptainActions";

type Thread = EnvironmentThreadShell;

type Request =
  | { readonly kind: "captain"; readonly captain: Captain | null; readonly section: string | null }
  | { readonly kind: "promote"; readonly thread: Thread }
  | { readonly kind: "routines"; readonly captain: Captain }
  | {
      readonly kind: "section";
      readonly edit: Section | null;
      readonly move: ReadonlyArray<Thread>;
      readonly captain: Captain | null;
    };

const useRequest = create<{ request: Request | null }>(() => ({ request: null }));
const open = (request: Request) => useRequest.setState({ request });
const newSection = (move: ReadonlyArray<Thread>, captain: Captain | null = null) =>
  open({ kind: "section", edit: null, move, captain });
export const openNewSection = (move: ReadonlyArray<Thread>) => newSection(move);
export const openMakeCaptain = (thread: Thread) => open({ kind: "promote", thread });

export function useLastVisited() {
  const local = useUiStateStore((state) => state.threadLastVisitedAtById);
  return (thread: Thread) =>
    resolveThreadLastVisitedAt(thread.lastVisitedAt, local[threadKeyOf(thread)]);
}

const ROW_CLASS =
  "group/captain-row flex w-full min-w-0 cursor-pointer items-center rounded-lg border border-transparent text-left outline-none hover:bg-sidebar-row-hover focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset";
const ICON_BUTTON_CLASS =
  "inline-flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-md text-sidebar-muted-foreground outline-none hover:bg-sidebar-row-hover hover:text-sidebar-foreground focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring";
const TIME_CLASS = "shrink-0 text-sidebar-muted-foreground text-xs tabular-nums";
/** The captain or section color, set on an element and read by its children. */
const HUE = "--captain-hue";
const hue = (color: string) => ({ [HUE]: color }) as CSSProperties;
const TARGET_CLASS = "bg-primary/15 ring-1 ring-primary/55 ring-inset";
const OPEN_CLASS = "border-primary/50 bg-primary/15 hover:bg-primary/20";

const VIEW_ICONS = {
  inbox: InboxIcon,
  active: ListTodoIcon,
  calendar: CalendarDaysIcon,
  news: NewspaperIcon,
  brain: BrainIcon,
  observatory: NetworkIcon,
  workspace: LayoutDashboardIcon,
} satisfies Record<(typeof VIEWS)[number]["value"], LucideIcon>;
/** Which tabs keep a button of their own when not all fit. The two with counts come first. */
const KEPT_VIEWS = (
  ["inbox", "active", "workspace", "calendar", "observatory", "news", "brain"] as const
).map((kept) => VIEWS.find(({ value }) => value === kept)!);

/** The round button at the foot of the sidebar that calls the assistant, and hangs up. */
export function AssistantCallButton() {
  const gt = useGT();
  const assistant = useMyDay((state) => state.assistant);
  const isCalled = useAssistantCall((state) => state.call !== null);
  if (!assistant) return null;
  return (
    <button
      type="button"
      onClick={toggleAssistant}
      aria-label={gt`Gọi trợ lý`}
      aria-expanded={isCalled}
      aria-keyshortcuts="Control+D"
      className={cn(
        "flex size-8 shrink-0 items-center justify-center rounded-full border border-primary/40 transition-colors",
        isCalled
          ? "bg-primary text-primary-foreground"
          : "bg-primary/15 text-primary hover:bg-primary/25",
      )}
    >
      <MicIcon className="size-4" />
    </button>
  );
}

/** Where the workspace was opened from. */
let lastChat = "/";

/**
 * The row of tabs. Tabs are icons with a tip, and only the open one has its
 * name beside it, so no name is ever cut off. A wide sidebar shows them all. The row has at most
 * five buttons, and the last one holds the tabs that did not fit.
 */
export function SidebarNav(props: {
  readonly threads: ReadonlyArray<Thread>;
  readonly partition: SidebarPartition;
  readonly view: SidebarView;
  readonly onViewChange: (view: SidebarView) => void;
}) {
  const { inbox, active } = useThreadViews(props.threads, props.partition);
  const gt = useGT();
  const m = useMessages();
  const { options } = useSidebarOptions();
  const router = useRouter();
  const navigate = useNavigate();
  const { isMobile, setOpen, setOpenMobile } = useSidebar();
  const pathname = useLocation({ select: (location) => location.pathname.replace(/\/$/, "") });
  const asked = useSidebarView((state) => state.asked);
  const hasCompanion = useMyDay((state) => state.hasCompanion);
  const focus = useFocusBlock();
  const counts: Partial<Record<string, number>> = { inbox: inbox.length, active: active.length };

  const reveal = useEffectEvent(() => (isMobile ? setOpenMobile(true) : setOpen(true)));
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- a list asked for by shortcut or voice must be on screen
  useEffect(() => {
    if (asked > 0) reveal();
  }, [asked]);

  const { draftId, threadId } = useParams({ strict: false });
  const chatId = draftId ?? threadId;
  const chat = useLocation({
    // The parameters can be a moment older than the address, so it has to hold them.
    select: ({ pathname: path, href }) =>
      path === "/" || (chatId && decodeURIComponent(path).endsWith(`/${chatId}`)) ? href : null,
  });
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- remembers where the workspace was opened from, however it is opened
  useEffect(() => {
    if (chat !== null) lastChat = chat;
  }, [chat]);

  // A list and a page can be open together. There is room for one name, and the page has it.
  const named = VIEWS.find(({ value }) => pathname === `/${value}`)?.value ?? props.view;
  // A hidden view that is open stays listed, so there is a way back out of it.
  const usable = VIEWS.filter(({ value }) => hasCompanion || value !== "brain");
  const listed = usable.filter(({ value }) => !options.hiddenViews.includes(value));
  const { row, more } = fitRow(
    usable.filter((view) => listed.includes(view) || props.view === view.value),
    KEPT_VIEWS,
  );
  const shortcutOf = (view: (typeof VIEWS)[number]) => {
    const place = listed.indexOf(view) + 1;
    return place > 0 ? `⌥ ${place}` : undefined;
  };
  const openPage = (page: Exclude<(typeof VIEWS)[number]["value"], "inbox" | "active">) => {
    if (isMobile) setOpenMobile(false);
    // A second press leaves the workspace, for the chat he came from. The workspace would take a
    // thread that is navigated to as a panel, so it is not asked.
    if (page === "workspace" && pathname === "/workspace")
      return router.history.push(lastChat, undefined, { ignoreBlocker: true });
    void navigate({ to: `/${page}` });
  };
  return (
    <div className="@container flex flex-col gap-1.5 pb-1.5">
      <nav aria-label={gt`Views`} className="flex gap-0.5">
        {row.map((view) => {
          const { value } = view;
          const label = m(view.label);
          const Icon = VIEW_ICONS[value];
          const isList = value === "inbox" || value === "active";
          const isOpen = isList ? props.view === value : pathname === `/${value}`;
          const count = counts[value] ?? 0;
          const shortcut = shortcutOf(view);
          const isResting = value === "news" && focus !== null;
          return (
            <SharedTooltipTrigger
              key={value}
              side="bottom"
              label={
                <span className="flex items-center gap-2">
                  {isResting ? gt`${label}, để sau khung ${focus}` : label}
                  {shortcut ? <Kbd>{shortcut}</Kbd> : null}
                </span>
              }
              render={
                <button
                  type="button"
                  aria-label={count > 0 ? `${label}, ${count}` : label}
                  {...(isList
                    ? { "aria-pressed": isOpen }
                    : { "aria-current": isOpen ? ("page" as const) : undefined })}
                  onClick={() => {
                    if (isList) return props.onViewChange(isOpen ? null : value);
                    openPage(value);
                  }}
                  className={cn(
                    ROW_CLASS,
                    "relative h-8 w-auto min-w-6 flex-1 justify-center gap-1.5 text-sidebar-muted-foreground text-xs",
                    isOpen &&
                      "border-primary/40 bg-primary/12 text-sidebar-foreground hover:bg-primary/16",
                    named === value && "flex-none px-2",
                    isResting && !isOpen && "opacity-50",
                  )}
                >
                  <span className="relative">
                    <Icon className="size-4" />
                    {count > 0 ? (
                      <span
                        className={cn(
                          "absolute -top-2 left-2 min-w-3.5 rounded-full px-0.5 text-center text-3xs tabular-nums",
                          value === "inbox"
                            ? "bg-primary text-primary-foreground"
                            : "bg-muted text-foreground",
                        )}
                      >
                        {count > 99 ? "99+" : count}
                      </span>
                    ) : null}
                  </span>
                  <span
                    className={cn(
                      "hidden whitespace-nowrap @min-[30rem]:inline",
                      // The longest name needs a wider sidebar, or it pushes the icons out.
                      named === value &&
                        (value === "workspace" ? "@min-[19rem]:inline" : "@min-[14rem]:inline"),
                      count > 0 && "ps-1.5",
                    )}
                  >
                    {label}
                  </span>
                </button>
              }
            />
          );
        })}
        {more.length > 0 ? (
          <MoreButton
            label={gt`Trang khác`}
            items={more.flatMap((view) => {
              const { value } = view;
              const label = m(view.label);
              // Lists are always kept in the row: opening one is not going to a page.
              if (value === "inbox" || value === "active") return [];
              const Icon = VIEW_ICONS[value];
              return {
                key: value,
                label,
                icon: <Icon aria-hidden className="size-4 shrink-0" />,
                shortcut: shortcutOf(view),
                isOpen: pathname === `/${value}`,
                isResting: value === "news" && focus !== null,
                onOpen: () => openPage(value),
              };
            })}
          />
        ) : null}
      </nav>
      <AppShortcuts />
    </div>
  );
}

/** The name of the focus block that is on now, or null. */
function useFocusBlock(): string | null {
  const minute = useNowMinute();
  const routine = useMyDay((state) => state.routine);
  const lark = useMyDay((state) => state.lark);
  const now = new Date(`${minute}:00.000Z`);
  const entries = entriesOf(now, routine, lark?.events ?? []);
  const block = nowAndNext(entries, now.getHours() * 60 + now.getMinutes()).now;
  return block?.kind === "focus" ? block.title : null;
}

function useThreadViews(threads: ReadonlyArray<Thread>, partition: SidebarPartition) {
  const lastVisited = useLastVisited();
  const now = `${useNowMinute()}:00.000Z`;
  // Captains read their own crew's replies. Only a question from the crew reaches the user.
  const crew = new Set(partition.captains.flatMap((captain) => captain.workers.map(threadKeyOf)));
  const inbox: Thread[] = [];
  const active: Thread[] = [];
  for (const thread of openThreads(threads, now)) {
    const presence = threadPresence(thread, lastVisited(thread));
    if (presence === "working") active.push(thread);
    else if (presence === "attention" || (presence === "unread" && !crew.has(threadKeyOf(thread))))
      inbox.push(thread);
  }
  return { inbox, active };
}

export interface CaptainSidebarProps {
  readonly partition: SidebarPartition;
  readonly arranged: ArrangedSidebar;
  readonly threads: ReadonlyArray<Thread>;
  readonly view: SidebarView;
  /** False while search results take the sidebar. */
  readonly showLists: boolean;
  readonly routeThreadKey: string | null;
  readonly environments: ReadonlyArray<{
    readonly environmentId: EnvironmentId;
    readonly label: string;
  }>;
  readonly connectedEnvironmentIds: ReadonlyArray<EnvironmentId>;
  readonly excludedEnvironmentIds: ReadonlySet<EnvironmentId>;
  readonly primaryEnvironmentId: EnvironmentId | null;
  readonly onChangeEnvironmentFilter: (next: ReadonlySet<EnvironmentId>) => void;
  /** Labels such as ⌘3, shown while the user holds the modifier. */
  readonly jumpLabels: ReadonlyMap<string, string> | null;
  readonly projectOf: (thread: Thread) => EnvironmentProject | null;
  /** Draws T3 Code's own row for a thread. */
  readonly renderThread: (thread: Thread, style: RowStyle) => ReactNode;
  readonly onOpen: (ref: ScopedThreadRef) => void;
  /** Without a project, the new thread goes where the current one is. */
  readonly onNewThread: (project: ScopedProjectRef | null, group?: ThreadGroup) => void;
  readonly onNewChat: () => void;
  readonly onSettle: (ref: ScopedThreadRef) => void;
  readonly onArchive: (ref: ScopedThreadRef) => void;
  readonly onMoved: () => void;
  /** A drag that began in the chat list. */
  readonly chatDragging: boolean;
  readonly chatsOpen: boolean;
  readonly onToggleChats: () => void;
}

const DropLine = () => (
  <li aria-hidden className="relative z-10 h-0 list-none">
    <span className="absolute inset-x-1.5 -top-px h-0.5 rounded-full bg-primary" />
  </li>
);

/** A drop place that takes over a header's buttons during a drag, so nothing below it moves. */
const dropPill = (isTarget: boolean) =>
  cn(
    "flex h-7 items-center gap-1 rounded-md border border-dashed px-2 text-xs",
    isTarget
      ? "border-primary bg-primary/15 text-sidebar-foreground"
      : "border-sidebar-border text-sidebar-muted-foreground",
  );

const refOf = (thread: Thread) => scopeThreadRef(thread.environmentId, thread.id);
const lucideOf = (icon: ThreadGroup["icon"]): CaptainLook | undefined =>
  icon?.kind === "lucide" ? { name: icon.name, color: icon.color } : undefined;

/** A view (Inbox, Active work, Calendar), or the captains and sections that sit above Chats. */
export function CaptainSidebar(props: CaptainSidebarProps) {
  const gt = useGT();
  const m = useMessages();
  const lead = useAvengersLook();
  const { partition, arranged, routeThreadKey } = props;
  const { captains } = partition;
  const { tiles, rows, sections, collapsed, prefsOf } = arranged;
  const { options } = useSidebarOptions();
  const views = useThreadViews(props.threads, partition);
  const routines = useRoutines(props.connectedEnvironmentIds);
  const lastVisited = useLastVisited();
  const now = Date.parse(`${useNowMinute()}:00.000Z`);
  const actions = useCaptainActions();

  const request = useRequest((state) => state.request);
  const dragItem = useSidebarDrag((state) => state.item);
  const target = useSidebarDrag((state) => state.target);
  const close = () => useRequest.setState({ request: null });
  // A tile's card opens beside the sidebar. Beside the tile, it would cover the next one.
  const [cardOffset, setCardOffset] = useState(4);

  const machineOf = (id: EnvironmentId) =>
    props.environments.length > 1
      ? props.environments.find((entry) => entry.environmentId === id)?.label
      : undefined;
  const presenceOf = (thread: Thread) => threadPresence(thread, lastVisited(thread));
  const captainPresence = (captain: Captain) =>
    urgentPresence([
      presenceOf(captain.thread),
      ...captain.workers.map(presenceOf).filter((presence) => presence !== "unread"),
    ]);
  const sectionNames = sections.map((section) => section.name);
  const sectionNamed = (key: string) => sections.find((section) => section.key === key) ?? null;
  const captainWith = (key: string) => captains.find((captain) => captain.key === key) ?? null;
  const iconOf = (section: Section): ThreadGroup["icon"] => {
    const chosen = prefsOf(section.key).icon;
    return section.group?.icon ?? (chosen ? { kind: "lucide", ...chosen } : undefined);
  };
  const colorOf = (section: Section) => {
    const color = options.icons ? groupIconColor(iconOf(section)) : undefined;
    return color ? LOOK_COLORS[color] : null;
  };
  const styleOf = (key: string): RowStyle => prefsOf(key).rows ?? options.rows;

  const showMenu = async <T extends string>(
    event: MouseEvent,
    items: ReadonlyArray<ContextMenuItem<T>>,
  ): Promise<T | null> => {
    event.preventDefault();
    const position = { x: event.clientX, y: event.clientY };
    const source = contextMenuSourceOf(event);
    return (await readLocalApi()?.contextMenu.show(items, position, source)) ?? null;
  };

  const captainMenu = async (event: MouseEvent, captain: Captain) => {
    const { thread } = captain;
    const picked = await showMenu<string>(event, [
      { id: "edit", label: gt`Edit captain…` },
      { id: "routines", label: gt`Routines…` },
      { id: "new-thread", label: gt`New thread under this captain` },
      {
        id: "move",
        label: gt`Show in`,
        separatorBefore: true,
        children: [
          { id: "tile", label: gt`Top, as a big tile`, checked: captain.tile },
          {
            id: "row",
            label: gt`Top, as a row`,
            checked: !captain.tile && captain.section === null,
          },
          ...sections.map((section, index) => ({
            id: `section:${section.key}`,
            label: section.name,
            checked: captain.section !== null && sectionKeyOf(captain.section) === section.key,
            separatorBefore: index === 0,
          })),
          { id: "new-section", label: gt`New section…`, separatorBefore: true },
        ],
      },
      { id: "retire", label: gt`Turn into a normal thread`, separatorBefore: true },
      { id: "archive", label: gt`Archive captain`, destructive: true },
    ]);
    if (picked === null) return;
    if (picked === "edit") open({ kind: "captain", captain, section: null });
    else if (picked === "routines") open({ kind: "routines", captain });
    else if (picked === "new-thread")
      props.onNewThread(
        scopeProjectRef(thread.environmentId, thread.projectId),
        captainGroup(thread.id, { ...captain, name: thread.title }),
      );
    else if (picked === "new-section") newSection([], captain);
    else if (picked === "retire") void actions.retire(captain);
    else if (picked === "archive") {
      const confirmed = await requestConfirmDialog(
        captain.workers.length > 0
          ? `Archive ${thread.title}? Its open threads stay in a section named ${thread.title}.`
          : `Archive ${thread.title}?`,
      );
      if (confirmed) props.onArchive(refOf(thread));
    } else
      void actions.placeCaptain(captain, {
        tile: picked === "tile",
        section: picked.startsWith("section:")
          ? (sectionNamed(picked.slice("section:".length))?.name ?? null)
          : null,
      });
  };

  const sectionKeys = sections.map((section) => section.key);
  const newThreadIn = (section: Section) => {
    const recent = section.threads[0];
    const icon = iconOf(section);
    props.onNewThread(
      recent ? scopeProjectRef(recent.environmentId, recent.projectId) : null,
      section.group ?? {
        id: randomUUID(),
        name: section.name,
        ...(icon ? { icon } : {}),
      },
    );
  };

  const sectionMenu = async (event: MouseEvent, section: Section, index: number) => {
    const { key, threads } = section;
    const prefs = prefsOf(key);
    const done = threads.filter((thread) => presenceOf(thread) === "idle");
    const picked = await showMenu<string>(event, [
      { id: "thread", label: gt`New thread here` },
      { id: "captain", label: gt`New captain here…` },
      { id: "edit", label: gt`Edit name, icon and color…`, separatorBefore: true },
      {
        id: "rows",
        label: gt`Show threads as`,
        children: [
          { id: "rows:", label: gt`Same as sidebar`, checked: prefs.rows === undefined },
          ...ROW_STYLES.map(({ value, label }, position) => ({
            id: `rows:${value}`,
            label: m(label),
            checked: prefs.rows === value,
            separatorBefore: position === 0,
          })),
        ],
      },
      {
        id: "sort",
        label: gt`Sort by`,
        children: [
          { id: "sort:", label: gt`Same as sidebar`, checked: prefs.sort === undefined },
          ...SORTS.map(({ value, label }, position) => ({
            id: `sort:${value}`,
            label: m(label),
            checked: prefs.sort === value,
            separatorBefore: position === 0,
          })),
          { id: "sort:manual", label: gt`My order`, checked: prefs.sort === "manual" },
        ],
      },
      ...(index > 0 ? [{ id: "up", label: gt`Move up`, separatorBefore: true }] : []),
      ...(index < sections.length - 1
        ? [{ id: "down", label: gt`Move down`, separatorBefore: index === 0 }]
        : []),
      ...(done.length > 0
        ? [{ id: "settle", label: gt`Settle ${done.length} quiet`, separatorBefore: true }]
        : []),
      { id: "remove", label: gt`Remove section`, destructive: true, separatorBefore: true },
    ]);
    if (picked === null) return;
    if (picked === "captain") open({ kind: "captain", captain: null, section: section.name });
    else if (picked === "thread") newThreadIn(section);
    else if (picked === "edit") open({ kind: "section", edit: section, move: [], captain: null });
    else if (picked.startsWith("rows:"))
      arranged.changePrefs(key, {
        rows: (picked.slice("rows:".length) || undefined) as RowStyle | undefined,
      });
    else if (picked.startsWith("sort:")) {
      const sort = (picked.slice("sort:".length) || undefined) as SectionSort | undefined;
      arranged.changePrefs(key, {
        sort,
        ...(sort === "manual" ? { order: threads.map(threadKeyOf) } : {}),
      });
    } else if (picked === "up")
      arranged.setOrder(placeBefore(sectionKeys, [key], sectionKeys[index - 1]!));
    else if (picked === "down")
      arranged.setOrder(placeBefore(sectionKeys, [key], sectionKeys[index + 2] ?? null));
    else if (picked === "settle") for (const thread of done) props.onSettle(refOf(thread));
    else if (picked === "remove" && (await actions.dissolveSection(section)))
      arranged.setMade((names) => names.filter((name) => sectionKeyOf(name) !== key));
  };

  const submitSection = async (
    name: string,
    icon: CaptainLook | undefined,
    from: Extract<Request, { kind: "section" }>,
  ) => {
    const key = sectionKeyOf(name);
    const old = from.edit?.key;
    arranged.setMade((names) => [...names.filter((entry) => sectionKeyOf(entry) !== old), name]);
    if (old !== undefined) arranged.renamePrefs(old, key);
    arranged.changePrefs(key, { icon });
    if (from.edit)
      await actions.editSection(from.edit, name, icon ? { kind: "lucide", ...icon } : undefined);
    if (from.move.length > 0) {
      await actions.moveThreads(from.move, { name, group: null, icon });
      props.onMoved();
    }
    if (from.captain) await actions.placeCaptain(from.captain, { tile: false, section: name });
  };

  const orderCaptain = (key: string, before: string | null) =>
    arranged.setCaptainOrder(
      placeBefore(
        [...tiles, ...rows, ...sections.flatMap((section) => section.captains)].map(
          (captain) => captain.key,
        ),
        [key],
        before,
      ),
    );

  const holds = (section: Section, threads: ReadonlyArray<Thread>) => {
    const keys = section.threads.map(threadKeyOf);
    return threads.every((thread) => keys.includes(threadKeyOf(thread)));
  };
  /** The drop line shows only where the place in the list is kept. */
  const keepsPlace = (section: Section, threads: ReadonlyArray<Thread>) =>
    (prefsOf(section.key).sort ?? options.sort) === "manual" || holds(section, threads);

  const drop = (item: Dragged, to: DropTarget) => {
    if (item.kind === "section") {
      if (to.kind === "section-place")
        arranged.setOrder(placeBefore(sectionKeys, [item.key], to.before));
      return;
    }
    if (item.kind === "captain") {
      const { captain } = item;
      if (to.kind === "tiles" || to.kind === "top" || to.kind === "section")
        orderCaptain(captain.key, to.before);
      if (to.kind === "tiles") void actions.placeCaptain(captain, { tile: true, section: null });
      else if (to.kind === "top")
        void actions.placeCaptain(captain, { tile: false, section: null });
      else if (to.kind === "section") {
        const section = sectionNamed(to.key);
        if (section) void actions.placeCaptain(captain, { tile: false, section: section.name });
      }
      return;
    }
    const { threads } = item;
    if (to.kind === "new-section") return newSection(threads);
    if (to.kind === "chats") void actions.moveThreads(threads, null);
    else if (to.kind === "crew") {
      const captain = captainWith(to.key);
      if (captain) void actions.joinCrew(threads, captain);
    } else if (to.kind === "section") {
      const section = sectionNamed(to.key);
      if (!section) return;
      if (keepsPlace(section, threads))
        arranged.changePrefs(section.key, {
          sort: "manual",
          order: placeBefore(section.threads.map(threadKeyOf), threads.map(threadKeyOf), to.before),
        });
      if (!holds(section, threads))
        void actions.moveThreads(threads, { ...section, icon: lucideOf(iconOf(section)) });
    }
    props.onMoved();
  };
  useDropHandler(drop);

  const describe = (item: Dragged, to: DropTarget): string => {
    switch (to.kind) {
      case "section": {
        const section = sectionNamed(to.key);
        return item.kind === "threads" && section && holds(section, item.threads)
          ? gt`Move here`
          : gt`Move to ${section?.name ?? "section"}`;
      }
      case "crew":
        return gt`Give to ${captainWith(to.key)?.thread.title ?? "captain"}`;
      case "chats":
        return gt`Back to Chats`;
      case "new-section":
        return gt`Start a new section`;
      case "tiles":
        return gt`Pin at the top`;
      case "top":
        return gt`Show as a row`;
      case "section-place":
        return gt`Move here`;
    }
  };
  const drawDragged = (item: Dragged) => {
    if (item.kind === "captain")
      return {
        icon: <PixelAvatar look={item.captain.look} className="size-7" />,
        title: item.captain.thread.title,
      };
    if (item.kind === "section") {
      const section = sectionNamed(item.key);
      const icon = section && options.icons ? iconOf(section) : undefined;
      return {
        icon: icon ? <ThreadGroupIcon icon={icon} className="size-4 shrink-0" /> : null,
        title: item.name,
      };
    }
    const thread = item.threads[0]!;
    const project = props.projectOf(thread);
    return {
      icon: project ? <ProjectFavicon project={project} className="size-5 shrink-0" /> : null,
      title: thread.title,
    };
  };

  const captainDragProps = (captain: Captain) => ({
    [DROP.captain]: captain.key,
    onPointerDown: (event: { readonly nativeEvent: PointerEvent }) =>
      startSidebarDrag(event.nativeEvent, {
        item: () => ({ kind: "captain", captain }),
        keys: () => [captain.key],
        context: () => ({ refs: [refOf(captain.thread)], title: captain.thread.title }),
      }),
  });
  const crewZone = (captain: Captain) => ({
    [DROP.crew]: captain.key,
    [DROP.crewGroup]: captain.thread.group?.id,
  });
  const takesCrew = (captain: Captain) => target?.kind === "crew" && target.key === captain.key;
  const lineBefore = (kind: "tiles" | "top", key: string | null) =>
    target?.kind === kind && target.before === key;

  const crewRows = (captain: Captain) => (
    <ul
      className="my-0.5 ms-3.5 flex flex-col gap-px border-s-2 ps-1.5"
      style={{
        ...hue(LOOK_COLORS[captain.look.color]),
        borderColor: "color-mix(in srgb,var(--captain-hue) 45%,transparent)",
      }}
    >
      {captain.workers.map((worker) => props.renderThread(worker, options.rows))}
    </ul>
  );

  const card = (captain: Captain) => (
    <CaptainCard
      captain={captain}
      presence={captainPresence(captain)}
      presenceOf={presenceOf}
      machine={machineOf(captain.thread.environmentId)}
      nextRun={nextRun(routinesOf(routines, captain.thread))}
      now={now}
    />
  );
  const mood = (captain: Captain) =>
    options.motion ? moodOf(captainPresence(captain), activityOf(captain.thread), now) : undefined;

  /** One line under the name: what the user most needs to know about this captain now. */
  const statusLine = (captain: Captain): ReactNode => {
    const own = presenceOf(captain.thread);
    const busy = captain.workers.filter((worker) => presenceOf(worker) === "working").length;
    if (captainPresence(captain) === "attention")
      return (
        <span className="text-warning-foreground">
          <T>Needs your answer</T>
        </span>
      );
    if (own === "working" || busy > 0)
      return (
        <span className="text-success-foreground">
          {busy > 0 ? `${busy} ${busy === 1 ? "thread" : "threads"} running` : gt`Working`}
        </span>
      );
    return (
      [captain.role, machineOf(captain.thread.environmentId)].filter(Boolean).join(" · ") ||
      gt`Captain`
    );
  };

  const crewToggle = (captain: Captain) => {
    const isExpanded = arranged.showsCrew(captain);
    return (
      <button
        type="button"
        aria-expanded={isExpanded}
        aria-label={gt`${captain.workers.length} threads under ${captain.thread.title}`}
        onClick={() => arranged.toggleCrew(captain.key)}
        className="flex h-4 cursor-pointer items-center gap-0.5 rounded-full bg-sidebar-control-surface px-1.5 text-2xs text-sidebar-muted-foreground tabular-nums outline-none hover:text-sidebar-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
      >
        {captain.workers.length}
        <ChevronDownIcon
          className={cn("size-2.5 transition-transform", !isExpanded && "-rotate-90")}
        />
      </button>
    );
  };

  const captainRow = (captain: Captain) => {
    const { thread } = captain;
    const isActive = captain.key === routeThreadKey;
    const isExpanded = arranged.showsCrew(captain);
    const next = nextRun(routinesOf(routines, thread));
    const jump = props.jumpLabels?.get(captain.key);
    return (
      <div
        key={captain.key}
        {...crewZone(captain)}
        style={hue(LOOK_COLORS[captain.look.color])}
        className={cn("rounded-lg", takesCrew(captain) && TARGET_CLASS)}
      >
        <div
          {...captainDragProps(captain)}
          onContextMenu={(event) => void captainMenu(event, captain)}
          className={cn(ROW_CLASS, isActive && OPEN_CLASS)}
        >
          <ThreadHoverCardTrigger
            card={card(captain)}
            disabled={dragItem !== null}
            render={
              <button
                type="button"
                aria-current={isActive ? "page" : undefined}
                onClick={() => props.onOpen(refOf(thread))}
                className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-lg py-2 ps-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
              />
            }
          >
            <span className="relative shrink-0">
              <PixelAvatar
                look={captain.look}
                status={threadBotStatus(captain.thread)}
                mood={mood(captain)}
                className="size-9"
              />
              <span className="absolute -end-1.5 -bottom-0.5 flex">
                <PresenceBadge presence={captainPresence(captain)} />
              </span>
            </span>
            <span className="min-w-0 flex-1">
              <span className="line-clamp-2 text-sm leading-tight font-medium" dir="auto">
                {thread.title}
              </span>
              <span className="block truncate text-sidebar-muted-foreground text-xs" dir="auto">
                {statusLine(captain)}
              </span>
            </span>
          </ThreadHoverCardTrigger>
          <span className="flex shrink-0 flex-col items-end gap-0.5 ps-1.5 pe-2">
            <span className={TIME_CLASS}>
              {jump ?? <RelativeTimeLabel timestamp={activityOf(thread)} />}
            </span>
            <span className="flex h-4 items-center gap-1.5">
              {next ? (
                <span
                  className={cn(TIME_CLASS, "flex items-center gap-1 text-2xs")}
                  aria-label={gt`Next run ${nextRunLabel(next, now)}`}
                >
                  <CalendarClockIcon className="size-3" />
                  {nextRunLabel(next, now)}
                </span>
              ) : null}
              {captain.workers.length > 0 ? crewToggle(captain) : null}
            </span>
          </span>
        </div>
        {isExpanded ? crewRows(captain) : null}
      </div>
    );
  };

  const isSmall = options.captains === "small";
  const captainTile = (captain: Captain) => {
    const { thread } = captain;
    const alias = captainAlias(thread.title);
    const character =
      alias === thread.title ? null : thread.title.slice(0, thread.title.indexOf(" - "));
    const isActive = captain.key === routeThreadKey;
    const presence = captainPresence(captain);
    return (
      <div
        key={captain.key}
        {...crewZone(captain)}
        {...captainDragProps(captain)}
        onPointerEnter={(event) => {
          const tile = event.currentTarget;
          const grid = tile.closest(`[${DROP.tiles}]`) ?? tile;
          setCardOffset(
            grid.getBoundingClientRect().right - tile.getBoundingClientRect().right + 12,
          );
        }}
        style={hue(LOOK_COLORS[captain.look.color])}
        className={cn(
          "relative rounded-xl",
          takesCrew(captain) && TARGET_CLASS,
          dragItem?.kind === "captain" && dragItem.captain.key === captain.key && "opacity-40",
        )}
      >
        {lineBefore("tiles", captain.key) ? (
          <span className="absolute inset-y-2 -start-1 w-0.5 rounded-full bg-primary" />
        ) : null}
        <ThreadHoverCardTrigger
          card={card(captain)}
          side="right"
          sideOffset={cardOffset}
          disabled={dragItem !== null}
          render={
            <button
              type="button"
              aria-current={isActive ? "page" : undefined}
              onClick={() => props.onOpen(refOf(thread))}
              onContextMenu={(event) => void captainMenu(event, captain)}
              className={cn(
                ROW_CLASS,
                "relative flex-col overflow-hidden rounded-xl",
                isSmall ? "gap-1 px-0.5 pt-2 pb-1.5" : "gap-1.5 px-1 pt-3 pb-2",
                isActive && OPEN_CLASS,
              )}
            />
          }
        >
          {isActive || presence === "working" ? (
            <span
              aria-hidden
              className="pointer-events-none absolute inset-0"
              data-captain-glow={presence === "working" && options.motion}
              style={{
                background:
                  "radial-gradient(circle at 50% 38%,color-mix(in srgb,var(--captain-hue) 30%,transparent),transparent 68%)",
              }}
            />
          ) : null}
          <span className="relative transition-transform duration-150 group-hover/captain-row:-translate-y-0.5 motion-reduce:transition-none">
            <PixelAvatar
              look={captain.look}
              status={threadBotStatus(captain.thread)}
              mood={mood(captain)}
              className={isSmall ? "size-8" : "size-12"}
            />
            <span className="absolute -end-1.5 bottom-0 flex">
              <PresenceBadge presence={presence} />
            </span>
          </span>
          <span
            className={cn(
              "relative w-full truncate text-center font-medium",
              isSmall ? "text-xs" : "text-sm",
            )}
            dir="auto"
          >
            {props.jumpLabels?.get(captain.key) ??
              (character ? (
                <>
                  <span className="block truncate">{character}</span>
                  <span className="block truncate text-2xs text-sidebar-muted-foreground">
                    {alias}
                  </span>
                </>
              ) : (
                thread.title
              ))}
          </span>
        </ThreadHoverCardTrigger>
        {captain.workers.length > 0 ? (
          <span className="absolute end-1 top-1">{crewToggle(captain)}</span>
        ) : null}
      </div>
    );
  };

  const heading = (heading: {
    readonly key: string;
    readonly name: string;
    readonly closed: ReactNode;
    readonly groupId?: string | undefined;
    readonly color: string | null;
    readonly icon?: ReactNode;
    readonly onAdd?: () => void;
    readonly onMenu?: (event: MouseEvent) => void;
  }) => {
    const isCollapsed = collapsed.includes(heading.key);
    return (
      <div
        className="group/section flex items-center gap-0.5 pe-0.5"
        style={heading.color ? hue(heading.color) : undefined}
        onContextMenu={(event) => heading.onMenu?.(event)}
      >
        <button
          type="button"
          data-sidebar-row={heading.groupId ? `group:active:${heading.groupId}` : undefined}
          aria-expanded={!isCollapsed}
          aria-label={
            heading.key === WORKING_KEY ? `${heading.name} ${arranged.working.length}` : undefined
          }
          style={
            heading.color
              ? { color: "color-mix(in oklab,var(--captain-hue) 72%,var(--sidebar-foreground))" }
              : undefined
          }
          onClick={() => arranged.toggleCollapsed(heading.key)}
          className={cn(
            ROW_CLASS,
            "h-8 flex-1 gap-2 px-2 hover:bg-transparent",
            heading.color
              ? "text-sidebar-foreground"
              : "text-sidebar-muted-foreground hover:text-sidebar-foreground",
          )}
        >
          {heading.icon}
          <span
            className="min-w-0 truncate font-semibold text-xs uppercase tracking-widest"
            dir="auto"
          >
            {heading.name}
          </span>
          <span
            aria-hidden
            className={cn(
              "h-px min-w-2 flex-1",
              heading.color
                ? "bg-linear-to-r from-primary/60 to-sidebar-border"
                : "bg-sidebar-border",
            )}
          />
          {isCollapsed ? (
            <>
              {heading.closed}
              <ChevronDownIcon className="size-3.5 shrink-0 -rotate-90" />
            </>
          ) : null}
        </button>
        <span className="hidden shrink-0 items-center group-focus-within/section:flex group-hover/section:flex pointer-coarse:flex">
          {heading.onAdd ? (
            <button
              type="button"
              aria-label={gt`New thread in ${heading.name}`}
              onClick={heading.onAdd}
              className={cn(ICON_BUTTON_CLASS, "size-6")}
            >
              <PlusIcon className="size-3.5" />
            </button>
          ) : null}
          {heading.onMenu ? (
            <button
              type="button"
              aria-label={`${heading.name} options`}
              onClick={heading.onMenu}
              className={cn(ICON_BUTTON_CLASS, "size-6")}
            >
              <EllipsisIcon className="size-4" />
            </button>
          ) : null}
        </span>
      </div>
    );
  };

  /** What a closed section still shows: its captains, then the projects its threads are in. */
  const closedSummary = (section: Section) => {
    const projects = new Map(
      section.threads.flatMap((thread) => {
        const project = props.projectOf(thread);
        return project ? [[`${project.environmentId}:${project.id}`, project] as const] : [];
      }),
    );
    const count = section.captains.length + section.threads.length;
    return (
      <span className="flex shrink-0 items-center gap-1.5">
        <PresenceBadge
          presence={urgentPresence([
            ...section.captains.map(captainPresence),
            ...section.threads.map(presenceOf),
          ])}
        />
        <span className="flex items-center gap-0.5">
          {section.captains.slice(0, 3).map((captain) => (
            <PixelAvatar key={captain.key} look={captain.look} className="size-4.5" />
          ))}
          {[...projects]
            .slice(0, Math.max(0, 3 - section.captains.length))
            .map(([key, project]) => (
              <span key={key} className="rounded-sm">
                <ProjectFavicon project={project} className="size-4 shrink-0" />
              </span>
            ))}
        </span>
        {count > 0 ? <span className="text-xs tabular-nums">{count}</span> : null}
      </span>
    );
  };

  // Outside the lists: a thread's menu can open these from search or a view too.
  const captainDialogProps = {
    sections: sectionNames,
    tileCount: tiles.length,
    initialEnvironmentId: props.primaryEnvironmentId,
    onClose: close,
    onCreated: (environmentId: EnvironmentId, threadId: Thread["id"]) =>
      props.onOpen(scopeThreadRef(environmentId, threadId)),
  };
  const dialogs = (
    <>
      {request?.kind === "captain" ? (
        <CaptainDialog
          key={request.captain?.key ?? "new"}
          captain={request.captain}
          promote={null}
          section={request.section}
          {...captainDialogProps}
        />
      ) : null}
      {request?.kind === "promote" ? (
        <CaptainDialog
          key={threadKeyOf(request.thread)}
          captain={null}
          promote={request.thread}
          section={request.thread.group ? sectionNameOf(request.thread.group) : null}
          {...captainDialogProps}
        />
      ) : null}
      {request?.kind === "routines" ? (
        <RoutinesDialog captain={request.captain} onClose={close} />
      ) : null}
      {request?.kind === "section" ? (
        <SectionDialog
          current={
            request.edit && { name: request.edit.name, icon: lucideOf(iconOf(request.edit)) }
          }
          taken={sectionNames}
          onSubmit={(name, icon) => void submitSection(name, icon, request)}
          onClose={close}
        />
      ) : null}
      <SidebarDragGhost draw={drawDragged} describe={describe} />
    </>
  );

  if (!props.showLists) return dialogs;
  if (props.view !== null) {
    const shown = props.view === "inbox" ? views.inbox : views.active;
    return (
      <>
        <ul className="flex flex-col gap-px pt-2">
          {shown.map((thread) => {
            const captain = captainWith(threadKeyOf(thread));
            return captain ? (
              <li key={captain.key} className="list-none">
                {captainRow({ ...captain, workers: [] })}
              </li>
            ) : (
              props.renderThread(thread, options.rows)
            );
          })}
        </ul>
        {shown.length === 0 ? (
          <div className="flex flex-col items-center gap-2 px-2 py-10 text-center text-sidebar-muted-foreground text-xs">
            <PixelAvatar
              look={{ name: "coffee", color: "gray" }}
              mood={options.motion ? "awake" : undefined}
              className="size-9 opacity-70"
            />
            {props.view === "inbox"
              ? gt`Nothing needs you right now.`
              : gt`No threads are working.`}
          </div>
        ) : null}
        {dialogs}
      </>
    );
  }

  const draggingThreads = dragItem?.kind === "threads" ? dragItem.threads : null;
  const isDraggingCaptain = dragItem?.kind === "captain";
  const openCrews = tiles.filter(arranged.showsCrew);
  const tilesAreRows = options.captains === "list";

  return (
    <div className="flex flex-col pb-1">
      <div {...{ [DROP.tiles]: tilesAreRows ? "rows" : "grid" }}>
        <div className="flex h-10 items-center gap-0.5 ps-2 pe-0.5">
          <span className="flex-1 font-medium text-sidebar-muted-foreground text-sm">
            <T>Captains</T>
          </span>
          {isDraggingCaptain ? (
            <span
              {...{ [DROP.top]: "" }}
              className={dropPill(target?.kind === "top" && target.before === null)}
            >
              <T>Show as a row</T>
            </span>
          ) : (
            <>
              <Menu>
                <MenuTrigger aria-label={gt`New captain or section`}>
                  <PlusIcon className="size-4.5" />
                </MenuTrigger>
                <MenuPopup align="end">
                  <MenuItem onClick={() => open({ kind: "captain", captain: null, section: null })}>
                    <T>New captain…</T>
                  </MenuItem>
                  <MenuItem onClick={() => newSection([])}>
                    <T>New section…</T>
                  </MenuItem>
                </MenuPopup>
              </Menu>
              <CustomizePanel
                environments={props.environments}
                excludedEnvironmentIds={props.excludedEnvironmentIds}
                onChangeEnvironmentFilter={props.onChangeEnvironmentFilter}
              />
            </>
          )}
        </div>
        {captains.length === 0 ? (
          <button
            type="button"
            onClick={() => open({ kind: "captain", captain: null, section: null })}
            className={cn(
              ROW_CLASS,
              "gap-3 border-sidebar-border border-dashed px-3 py-3 text-sidebar-muted-foreground text-xs",
            )}
          >
            <PixelAvatar
              look={lead ?? { name: "hard-hat", color: "violet" }}
              mood={options.motion ? "awake" : undefined}
              className="size-9"
            />
            <span>
              <span className="block font-medium text-sidebar-foreground text-sm">
                <T>Create your first captain</T>
              </span>
              <T>An agent that owns one job and runs its own threads</T>
            </span>
          </button>
        ) : null}
        {tiles.length === 0 ? null : tilesAreRows ? (
          <div className="flex flex-col gap-px">
            {tiles.map((captain) => (
              <Fragment key={captain.key}>
                {lineBefore("tiles", captain.key) ? <DropLine /> : null}
                {captainRow(captain)}
              </Fragment>
            ))}
          </div>
        ) : (
          <div
            className={cn(
              "grid gap-1.5 pb-1",
              isSmall
                ? "grid-cols-[repeat(auto-fill,minmax(3.25rem,1fr))]"
                : "grid-cols-[repeat(auto-fill,minmax(4.5rem,1fr))]",
            )}
          >
            {tiles.map(captainTile)}
          </div>
        )}
      </div>
      {tilesAreRows
        ? null
        : openCrews.map((captain) => (
            <div
              key={captain.key}
              {...crewZone(captain)}
              style={hue(LOOK_COLORS[captain.look.color])}
              className={cn("rounded-lg", takesCrew(captain) && TARGET_CLASS)}
            >
              {crewRows(captain)}
            </div>
          ))}
      <div {...{ [DROP.top]: "" }} className="flex flex-col gap-px">
        {rows.map((captain) => (
          <Fragment key={captain.key}>
            {lineBefore("top", captain.key) ? <DropLine /> : null}
            {captainRow(captain)}
          </Fragment>
        ))}
        {lineBefore("top", null) && rows.length > 0 ? <DropLine /> : null}
      </div>

      {arranged.working.length > 0 ? (
        <div className="pt-2">
          {heading({
            key: WORKING_KEY,
            name: gt({ context: "sidebar section" })`Working`,
            color: options.icons ? LOOK_COLORS.emerald : null,
            closed: <span className="text-xs tabular-nums">{arranged.working.length}</span>,
          })}
          {collapsed.includes(WORKING_KEY) ? null : (
            <ul className="flex flex-col gap-px">
              {arranged.working.map((thread) => props.renderThread(thread, options.rows))}
            </ul>
          )}
        </div>
      ) : null}

      {sections.map((section, index) => {
        const { key, threads } = section;
        const color = colorOf(section);
        const icon = iconOf(section);
        const into = target?.kind === "section" && target.key === key ? target : null;
        const line = into && draggingThreads && keepsPlace(section, draggingThreads) ? into : null;
        const isAway = partition.working.some(
          (thread) => thread.group && sectionKeyOf(sectionNameOf(thread.group)) === key,
        );
        return (
          <section
            key={key}
            aria-label={section.name}
            {...{ [DROP.section]: key }}
            style={hue(color ?? "var(--primary)")}
            className={cn(
              "relative rounded-lg pt-2 transition-colors",
              into && (line ? "bg-sidebar-row-hover/40" : TARGET_CLASS),
              dragItem?.kind === "section" && dragItem.key === key && "opacity-40",
            )}
          >
            {target?.kind === "section-place" && target.before === key ? (
              <span className="absolute inset-x-1.5 top-0.5 h-0.5 rounded-full bg-primary" />
            ) : null}
            <div
              {...{ [DROP.sectionHeading]: key }}
              onPointerDown={(event) =>
                startSidebarDrag(event.nativeEvent, {
                  item: () => ({ kind: "section", key, name: section.name }),
                  keys: () => [key],
                })
              }
            >
              {heading({
                key,
                name: section.name,
                groupId: section.group?.id,
                color,
                icon:
                  options.icons && icon ? (
                    <ThreadGroupIcon icon={icon} className="size-3.5 shrink-0" />
                  ) : null,
                onAdd: () => newThreadIn(section),
                onMenu: (event) => void sectionMenu(event, section, index),
                closed: closedSummary(section),
              })}
            </div>
            {collapsed.includes(key) ? null : (
              <>
                {section.captains.map((captain) => (
                  <Fragment key={captain.key}>
                    {isDraggingCaptain && into?.before === captain.key ? <DropLine /> : null}
                    {captainRow(captain)}
                  </Fragment>
                ))}
                <ul {...{ [DROP.threadRows]: "" }} className="flex flex-col gap-px">
                  {threads.map((thread) => (
                    <Fragment key={threadKeyOf(thread)}>
                      {line?.before === threadKeyOf(thread) ? <DropLine /> : null}
                      {props.renderThread(thread, styleOf(key))}
                    </Fragment>
                  ))}
                  {line?.before === null ? <DropLine /> : null}
                </ul>
                {section.captains.length + threads.length === 0 && !isAway ? (
                  <button
                    type="button"
                    onClick={() => newThreadIn(section)}
                    className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-sidebar-border border-dashed py-2.5 text-sidebar-muted-foreground text-xs outline-none hover:bg-sidebar-row-hover hover:text-sidebar-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
                  >
                    <PlusIcon className="size-3.5" />
                    <T>Start a thread, or drag one here</T>
                  </button>
                ) : null}
              </>
            )}
          </section>
        );
      })}
      {target?.kind === "section-place" && target.before === null ? (
        <span className="mx-1.5 mt-1 h-0.5 rounded-full bg-primary" />
      ) : null}

      <div
        {...{ [DROP.chats]: "" }}
        style={hue("var(--primary)")}
        className={cn("mt-2 rounded-lg", target?.kind === "chats" && TARGET_CLASS)}
      >
        <div className="flex h-10 items-center ps-2 pe-0.5">
          <button
            type="button"
            aria-expanded={props.chatsOpen}
            onClick={props.onToggleChats}
            className="flex flex-1 cursor-pointer items-center gap-1.5 rounded-md font-medium text-sidebar-muted-foreground text-sm outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
          >
            <T>Chats</T>
            <ChevronDownIcon
              className={cn("size-3 transition-transform", !props.chatsOpen && "-rotate-90")}
            />
          </button>
          {draggingThreads || props.chatDragging ? (
            <span
              {...{ [DROP.newSection]: "" }}
              className={dropPill(target?.kind === "new-section")}
            >
              <PlusIcon className="size-3.5" />
              <T>New section</T>
            </span>
          ) : (
            <Menu>
              <MenuTrigger aria-label={gt`Chat options`}>
                <EllipsisIcon className="size-4" />
              </MenuTrigger>
              <MenuPopup align="end">
                <MenuItem onClick={props.onNewChat}>
                  <T>New thread</T>
                </MenuItem>
                <MenuItem onClick={() => newSection([])}>
                  <T>New section…</T>
                </MenuItem>
              </MenuPopup>
            </Menu>
          )}
        </div>
      </div>
      {dialogs}
    </div>
  );
}

/** Stands in for the chat list when every thread has a place above it. */
export const NoLooseChats = () => (
  <p className="flex items-center justify-center gap-2 py-3 text-sidebar-muted-foreground text-xs">
    <MessagesSquareIcon className="size-3.5" />
    <T>Every thread is in a section</T>
  </p>
);
