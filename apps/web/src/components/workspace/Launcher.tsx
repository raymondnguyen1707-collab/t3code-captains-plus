/* oxlint-disable t3code/no-untranslated-copy -- This page belongs to a personal fork and is Vietnamese by design. */
import { GlobeIcon, PlusIcon, SearchIcon } from "lucide-react";
import { type KeyboardEvent, type ReactNode, useRef, useState } from "react";

import { useHandleNewThread } from "../../hooks/useHandleNewThread";
import { useNowMinute } from "../../hooks/useNowMinute";
import { isElectron } from "~/env";
import { cn } from "~/lib/utils";
import { useVisibleThreadShells } from "../../state/entities";
import { useLastVisited } from "../captains/CaptainSidebar";
import { activityOf, openThreads, sortThreads, threadPresence } from "../captains/captains.logic";
import { useChosenLooks } from "../captains/sidebarOptions";
import { ThreadBot } from "../captains/ThreadBot";
import { RelativeTimeLabel } from "../sidebar/SidebarThreadRow";
import { InputGroup, InputGroupAddon, InputGroupInput } from "../ui/input-group";
import { MESSAGE_APP_IDS, MESSAGE_APPS } from "./messages.logic";
import { AppIcon, MessageIcon, PageIcon } from "./ViewIcon";
import { APP_IDS, APPS, PAGE_IDS, PAGES, type View, webUrlOf } from "./workspace.logic";
import { useMyDay } from "../myday/mydayStore";

const MAX_THREADS = 12;
const plain = (words: string) =>
  words.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replaceAll("đ", "d");

const ITEM_CLASS =
  "flex min-w-0 cursor-pointer items-center gap-2.5 rounded-lg border border-transparent px-2.5 py-2 text-left text-sm outline-none hover:bg-accent focus-visible:border-ring focus-visible:bg-accent";

function Group(props: {
  readonly title: string;
  readonly children: ReactNode;
  readonly tiles?: boolean;
}) {
  return (
    <section className="flex flex-col gap-1">
      <h3 className="px-2.5 font-medium text-muted-foreground text-xs">{props.title}</h3>
      <div className={cn("grid gap-0.5", props.tiles && "@md:grid-cols-2 @2xl:grid-cols-4")}>
        {props.children}
      </div>
    </section>
  );
}

/** Lists everything a panel can show. */
export function Launcher(props: {
  readonly onChoose: (view: View) => void;
  /** Called before a new chat opens, which goes to whichever panel is in use. */
  readonly onNewThread: () => void;
  readonly autoFocus?: boolean;
}) {
  const [query, setQuery] = useState("");
  const list = useRef<HTMLDivElement>(null);
  const now = useNowMinute();
  const threads = useVisibleThreadShells();
  const lastVisited = useLastVisited();
  const { looks } = useChosenLooks();
  const { defaultProjectRef, handleNewThread } = useHandleNewThread();

  const wanted = plain(query.trim());
  const matches = (name: string) => plain(name).includes(wanted);
  const url = webUrlOf(query);
  const apps = APP_IDS.filter((app) => matches(APPS[app].name));
  const messages = isElectron
    ? MESSAGE_APP_IDS.filter((app) => matches(MESSAGE_APPS[app].name))
    : [];
  const hasCompanion = useMyDay((state) => state.hasCompanion);
  // Brain is read by the helper app, so without it there is nothing to open.
  const pages = PAGE_IDS.filter(
    (page) => (page !== "brain" || hasCompanion) && matches(PAGES[page]),
  );
  const listed = sortThreads(openThreads(threads, `${now}:00.000Z`), "recent")
    .filter((thread) => matches(thread.title))
    .slice(0, MAX_THREADS);
  const canStart = defaultProjectRef !== null && (wanted === "" || matches("Thread mới"));
  const isEmpty =
    !url && !canStart && apps.length + messages.length + pages.length + listed.length === 0;

  const items = () => [...(list.current?.querySelectorAll<HTMLButtonElement>("button") ?? [])];
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.nativeEvent.isComposing) return;
    const all = items();
    if (event.key === "Enter" && event.target instanceof HTMLInputElement) {
      event.preventDefault();
      all[0]?.click();
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const at = all.indexOf(document.activeElement as HTMLButtonElement);
      all[
        Math.max(0, Math.min(all.length - 1, at + (event.key === "ArrowDown" ? 1 : -1)))
      ]?.focus();
    }
  };

  return (
    <div className="@container flex min-h-0 flex-1 flex-col" onKeyDown={onKeyDown}>
      <div className="mx-auto flex min-h-0 w-full max-w-3xl flex-1 flex-col gap-3 p-3">
        <InputGroup className="shrink-0">
          <InputGroupAddon>
            <SearchIcon />
          </InputGroupAddon>
          <InputGroupInput
            aria-label="Tìm app, thread hoặc dán link"
            placeholder="Tìm app, thread hoặc dán link"
            value={query}
            autoFocus={props.autoFocus}
            onChange={(event) => setQuery(event.target.value)}
          />
        </InputGroup>
        <div ref={list} className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto pb-2">
          {url ? (
            <button
              type="button"
              className={ITEM_CLASS}
              onClick={() => props.onChoose({ kind: "web", url })}
            >
              <GlobeIcon className="size-4 shrink-0 text-muted-foreground" />
              <span className="min-w-0 truncate">Mở {url}</span>
            </button>
          ) : null}
          {apps.length > 0 ? (
            <Group title="App" tiles>
              {apps.map((app) => (
                <button
                  key={app}
                  type="button"
                  className={ITEM_CLASS}
                  onClick={() => props.onChoose({ kind: "app", app, url: APPS[app].url })}
                >
                  <AppIcon app={app} className="size-5" />
                  <span className="min-w-0 truncate">{APPS[app].name}</span>
                </button>
              ))}
            </Group>
          ) : null}
          {messages.length > 0 ? (
            <Group title="Tin nhắn" tiles>
              {messages.map((app) => (
                <button
                  key={app}
                  type="button"
                  className={ITEM_CLASS}
                  onClick={() => props.onChoose({ kind: "messages", app })}
                >
                  <MessageIcon app={app} className="size-5" />
                  <span className="min-w-0 truncate">{MESSAGE_APPS[app].name}</span>
                </button>
              ))}
            </Group>
          ) : null}
          {pages.length > 0 ? (
            <Group title="Trang T3" tiles>
              {pages.map((page) => (
                <button
                  key={page}
                  type="button"
                  className={ITEM_CLASS}
                  onClick={() => props.onChoose({ kind: "page", page })}
                >
                  <PageIcon page={page} />
                  <span className="min-w-0 truncate">{PAGES[page]}</span>
                </button>
              ))}
            </Group>
          ) : null}
          {canStart || listed.length > 0 ? (
            <Group title="Thread">
              {canStart ? (
                <button
                  type="button"
                  className={ITEM_CLASS}
                  onClick={() => {
                    props.onNewThread();
                    void handleNewThread(defaultProjectRef);
                  }}
                >
                  <PlusIcon className="size-4 shrink-0 text-muted-foreground" />
                  <span className="min-w-0 truncate">Thread mới</span>
                </button>
              ) : null}
              {listed.map((thread) => {
                const key = `${thread.environmentId}:${thread.id}`;
                return (
                  <button
                    key={key}
                    type="button"
                    className={ITEM_CLASS}
                    onClick={() =>
                      props.onChoose({
                        kind: "thread",
                        environmentId: thread.environmentId,
                        threadId: thread.id,
                      })
                    }
                  >
                    <ThreadBot
                      thread={thread}
                      chosen={looks[thread.id]}
                      presence={threadPresence(thread, lastVisited(thread))}
                      moves={false}
                      className="size-5 shrink-0"
                    />
                    <span className="min-w-0 flex-1 truncate" dir="auto">
                      {thread.title}
                    </span>
                    <span className="shrink-0 text-muted-foreground text-xs tabular-nums">
                      <RelativeTimeLabel timestamp={activityOf(thread)} />
                    </span>
                  </button>
                );
              })}
            </Group>
          ) : null}
          {isEmpty ? (
            <p className="px-2.5 text-muted-foreground text-sm">Không thấy “{query.trim()}”.</p>
          ) : null}
        </div>
      </div>
    </div>
  );
}
