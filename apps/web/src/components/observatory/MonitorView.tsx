/* oxlint-disable t3code/no-untranslated-copy -- This page belongs to a personal fork and is Vietnamese by design. */
import { useAtomValue } from "@effect/atom-react";
import { parseScopedThreadKey } from "@t3tools/client-runtime/environment";
import type { PendingUserInputDraftAnswer } from "@t3tools/client-runtime/state/pending-user-input";
import type { ScopedThreadRef } from "@t3tools/contracts";
import { type ReactNode, useEffect, useEffectEvent, useRef, useState } from "react";

import { cn, newMessageId } from "~/lib/utils";
import { useNowMinute } from "../../hooks/useNowMinute";
import { useMarkThreadVisited, useThreadActions } from "../../hooks/useThreadActions";
import {
  childThreadApprovalsAtom,
  environmentThreadDetails,
  threadEnvironment,
} from "../../state/threads";
import { useOrchestrationCommand } from "../../state/use-orchestration-command";
import { PixelAvatar } from "../captains/PixelAvatar";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Kbd } from "../ui/kbd";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import { toastManager } from "../ui/toast";
import { TONE_TEXT } from "./AgentGraphCanvas";
import { ModelName } from "./ModelName";
import {
  agoLabel,
  currentRow,
  isOverlayOpen,
  quickQuestion,
  sinceOf,
  type Tiers,
} from "./monitor.logic";
import type { AgentNode } from "./observatory.logic";
import { Approval, useRequestCommands } from "./threadRequests";

const QUIET = { reportFailure: false } as const;
const CONTINUE_TEXT = "Làm tiếp";

const refOf = (node: AgentNode): ScopedThreadRef => parseScopedThreadKey(node.key)!;

/** Commands a row can send. Each returns true when it landed; a failure shows a toast. */
function useRowCommands() {
  const requests = useRequestCommands();
  const startTurn = useOrchestrationCommand(threadEnvironment.startTurn, QUIET);
  return {
    ...requests,
    send: async ({ thread }: AgentNode, text: string) =>
      requests.landed(
        `Chưa gửi được tin cho ${thread.title}`,
        await startTurn({
          environmentId: thread.environmentId,
          input: {
            threadId: thread.id,
            message: { messageId: newMessageId(), role: "user", text, attachments: [] },
            modelSelection: thread.modelSelection,
            runtimeMode: thread.runtimeMode,
            interactionMode: thread.interactionMode,
          },
        }),
      ),
  };
}

function useSeen() {
  const markVisited = useMarkThreadVisited();
  const { markThreadUnread } = useThreadActions();
  return (nodes: ReadonlyArray<AgentNode>) => {
    const [first] = nodes;
    if (!first) return;
    const at = new Date().toISOString();
    for (const node of nodes) markVisited(refOf(node), at);
    const id = toastManager.add({
      type: "success",
      title: nodes.length === 1 ? `Đã xem ${first.name}` : `Đã xem ${nodes.length} việc`,
      actionProps: {
        children: "Hoàn tác",
        onClick: () => {
          toastManager.close(id);
          for (const node of nodes) markThreadUnread(refOf(node));
        },
      },
    });
  };
}

interface RowControls {
  readonly isCurrent: boolean;
  readonly now: number;
  /** The reply being typed, or null while its field is closed. */
  readonly draft: string | null;
  readonly onDraft: (draft: string | null) => void;
  readonly onChoose: () => void;
  readonly onOpen: () => void;
  readonly onSeen: () => void;
}

function ReplyButton({ draft, onDraft }: Pick<RowControls, "draft" | "onDraft">) {
  return (
    <Button
      size="xs"
      variant="outline"
      aria-expanded={draft !== null}
      onClick={() => onDraft(draft === null ? "" : null)}
    >
      Trả lời <Kbd>R</Kbd>
    </Button>
  );
}

const OpenButton = ({ onOpen }: Pick<RowControls, "onOpen">) => (
  <Button size="xs" variant="outline" onClick={onOpen}>
    Mở thread
  </Button>
);

function ReplyForm(props: {
  readonly name: string;
  readonly draft: string;
  readonly onDraft: (draft: string | null) => void;
  readonly onSend: (text: string) => Promise<boolean>;
}) {
  const [isSending, setIsSending] = useState(false);
  const text = props.draft.trim();
  return (
    <form
      className="mt-2 flex gap-2"
      onSubmit={async (event) => {
        event.preventDefault();
        if (text === "" || isSending) return;
        setIsSending(true);
        if (await props.onSend(text)) props.onDraft(null);
        setIsSending(false);
      }}
    >
      <Input
        autoFocus
        size="sm"
        className="flex-1"
        aria-label={`Trả lời ${props.name}`}
        placeholder={`Trả lời ${props.name}…`}
        value={props.draft}
        onChange={(event) => props.onDraft(event.target.value)}
        onKeyDown={(event) => {
          if (event.key !== "Escape" || event.nativeEvent.isComposing) return;
          event.preventDefault();
          props.onDraft(null);
        }}
      />
      <Button type="submit" size="sm" disabled={text === "" || isSending}>
        Gửi
      </Button>
    </form>
  );
}

function RowFrame(
  props: RowControls & {
    readonly node: AgentNode;
    readonly tier: "need" | "fresh";
    readonly children: ReactNode;
  },
) {
  const { node } = props;
  const isNeed = props.tier === "need";
  return (
    <li
      data-monitor-row={node.key}
      data-tier={props.tier}
      aria-current={props.isCurrent || undefined}
      tabIndex={-1}
      onClick={props.onChoose}
      className={cn(
        "flex scroll-my-4 gap-3 px-3.5 py-3 outline-none not-first:border-t",
        props.isCurrent && "bg-primary/8",
      )}
    >
      <PixelAvatar look={node.look} mood={isNeed ? "attention" : undefined} />
      <div className="min-w-0 flex-1 text-sm">
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
          <AgentLink node={node} onOpen={props.onOpen} />
          {isNeed ? (
            <span className={cn("shrink-0 font-medium text-xs", TONE_TEXT[node.status.tone])}>
              {node.status.label}
            </span>
          ) : null}
          <RowMeta node={node} now={props.now} />
        </div>
        {props.children}
      </div>
    </li>
  );
}

const AgentLink = ({ node, onOpen }: { node: AgentNode; onOpen: () => void }) => (
  <button
    type="button"
    onClick={onOpen}
    className="min-w-0 cursor-pointer truncate rounded-sm font-medium outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
  >
    {node.name}
  </button>
);

const RowMeta = ({ node, now }: { node: AgentNode; now: number }) => (
  <span className="flex min-w-0 shrink-0 items-center gap-3 text-muted-foreground text-xs sm:ml-auto max-sm:w-full">
    <ModelName slug={node.thread.modelSelection.model} />
    <span className="shrink-0 tabular-nums">{agoLabel(sinceOf(node), now)}</span>
  </span>
);

const resetClock = new Intl.DateTimeFormat("vi-VN", {
  day: "2-digit",
  month: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
});

function NeedRow(props: RowControls & { readonly node: AgentNode }) {
  const { node, draft, onDraft } = props;
  const { thread } = node;
  const ref = refOf(node);
  const commands = useRowCommands();
  const [isSending, setIsSending] = useState(false);
  const requests = useAtomValue(environmentThreadDetails.pendingRequestsAtom(ref));
  const children = useAtomValue(childThreadApprovalsAtom(ref));
  const approvals = requests?.approvals ?? [];
  const inputs = requests?.userInputs ?? [];
  const once = async (run: () => Promise<boolean>) => {
    setIsSending(true);
    const isDone = await run();
    setIsSending(false);
    return isDone;
  };

  if (node.status.tone === "failed") {
    const { runtime } = thread;
    const resetsAt = runtime?.usageLimitResetAt;
    const isOffline = node.status.label === "Ngoại tuyến";
    return (
      <RowFrame {...props} tier="need">
        <p className="mt-0.5 line-clamp-3 break-words" dir="auto">
          {isOffline
            ? "Máy chạy agent này đang mất kết nối."
            : resetsAt
              ? `Dùng lại được từ ${resetClock.format(Date.parse(resetsAt))}.`
              : (runtime?.lastError ?? "Lượt chạy dừng vì lỗi.")}
        </p>
        <div className="mt-2 flex flex-wrap gap-2">
          {isOffline ? (
            <OpenButton {...props} />
          ) : (
            <>
              <Button
                size="xs"
                disabled={isSending}
                onClick={() => void once(() => commands.send(node, CONTINUE_TEXT))}
              >
                Nhắn “{CONTINUE_TEXT}”
              </Button>
              <ReplyButton {...props} />
              {canDismiss(node) ? <SeenButton onSeen={props.onSeen} /> : null}
            </>
          )}
        </div>
        {draft === null || isOffline ? null : (
          <ReplyForm
            name={node.name}
            draft={draft}
            onDraft={onDraft}
            onSend={(text) => commands.send(node, text)}
          />
        )}
      </RowFrame>
    );
  }

  const quick = approvals.length === 0 && children.length === 0 ? quickQuestion(inputs) : null;
  if (quick) {
    const { question } = quick;
    const respond = (value: PendingUserInputDraftAnswer) => commands.answerQuick(ref, quick, value);
    return (
      <RowFrame {...props} tier="need">
        <p className="mt-0.5 whitespace-pre-line break-words" dir="auto">
          {question.question}
        </p>
        <div className="mt-2 flex flex-wrap gap-2">
          {question.options.map((option) => (
            <SharedTooltipTrigger
              key={option.value ?? option.label}
              label={option.description}
              render={
                <Button
                  size="xs"
                  variant="outline"
                  disabled={isSending}
                  onClick={() =>
                    void once(() =>
                      respond({ selectedOptionValues: [option.value ?? option.label] }),
                    )
                  }
                >
                  {option.label}
                </Button>
              }
            />
          ))}
          {question.allowCustomAnswer === false ? <OpenButton {...props} /> : null}
          {question.allowCustomAnswer === false ? null : <ReplyButton {...props} />}
        </div>
        {draft === null || question.allowCustomAnswer === false ? null : (
          <ReplyForm
            name={node.name}
            draft={draft}
            onDraft={onDraft}
            onSend={(text) => respond({ customAnswer: text })}
          />
        )}
      </RowFrame>
    );
  }

  return (
    <RowFrame {...props} tier="need">
      {approvals.map((approval) => (
        <Approval key={approval.requestId} thread={ref} approval={approval} commands={commands} />
      ))}
      {children.map((child) => (
        <Approval
          key={child.approval.requestId}
          thread={child.thread}
          approval={child.approval}
          from={child.title}
          commands={commands}
        />
      ))}
      {approvals.length + children.length === 0 ? (
        <>
          <p className="mt-0.5 line-clamp-3 break-words" dir="auto">
            {inputs[0]?.questions.map((question) => question.question).join(" · ") ??
              "Cần anh xử lý trong thread."}
          </p>
          <div className="mt-2">
            <OpenButton {...props} />
          </div>
        </>
      ) : null}
    </RowFrame>
  );
}

/** A failed run is put aside by a look, as in the thread list. A usage limit is not. */
const canDismiss = (node: AgentNode) =>
  node.status.tone === "done" ||
  (node.status.label === "Lỗi" && node.thread.latestRun?.status === "failed");

const SeenButton = ({ onSeen }: Pick<RowControls, "onSeen">) => (
  <Button size="xs" variant="outline" onClick={onSeen}>
    Đã xem <Kbd>E</Kbd>
  </Button>
);

function FreshRow(
  props: RowControls & { readonly node: AgentNode; readonly reply: string | null },
) {
  const { node, draft, onDraft } = props;
  const commands = useRowCommands();
  return (
    <RowFrame {...props} tier="fresh">
      <div className="mt-0.5 flex items-end gap-x-3 gap-y-2 max-sm:flex-col max-sm:items-start">
        <p className="line-clamp-2 min-w-0 flex-1 break-words" dir="auto">
          {props.reply ?? "Đã xong lượt, mở thread để xem."}
        </p>
        <div className="flex shrink-0 gap-2">
          <SeenButton onSeen={props.onSeen} />
          <ReplyButton {...props} />
        </div>
      </div>
      {draft === null ? null : (
        <ReplyForm
          name={node.name}
          draft={draft}
          onDraft={onDraft}
          onSend={(text) => commands.send(node, text)}
        />
      )}
    </RowFrame>
  );
}

function Tier(props: {
  readonly title: string;
  readonly count: number;
  readonly empty: string;
  readonly isUrgent?: boolean;
  readonly action?: ReactNode;
  readonly children: ReactNode;
}) {
  return (
    <section aria-label={props.title}>
      <div className="mb-2 flex h-7 items-center gap-2">
        <h2 className="font-medium text-sm">{props.title}</h2>
        <span className="text-muted-foreground text-sm tabular-nums">{props.count}</span>
        <div className="ml-auto">{props.action}</div>
      </div>
      {props.count === 0 ? (
        <p className="rounded-lg border px-3.5 py-3 text-muted-foreground text-sm">{props.empty}</p>
      ) : (
        <ul
          className={cn(
            "overflow-hidden rounded-lg border bg-card",
            props.isUrgent && "border-warning/60",
          )}
        >
          {props.children}
        </ul>
      )}
    </section>
  );
}

export function MonitorView(props: {
  readonly tiers: Tiers;
  readonly doingOf: (key: string) => string | null;
  /** The agent's last words, once they are loaded. */
  readonly replyOf: (key: string) => string | null;
  readonly onOpen: (key: string) => void;
}) {
  const { tiers, onOpen } = props;
  const now = Date.parse(`${useNowMinute()}:00.000Z`);
  const [chosen, setChosen] = useState<{ key: string; index: number } | null>(null);
  const [drafts, setDrafts] = useState<ReadonlyMap<string, string>>(new Map());
  const seen = useSeen();
  const list = useRef<HTMLDivElement>(null);
  const rows = [...tiers.need, ...tiers.fresh];
  const keys = rows.map((node) => node.key);
  const current = currentRow(keys, chosen);
  const choose = (key: string) => setChosen({ key, index: keys.indexOf(key) });
  const rowElement = (key: string) =>
    [...(list.current?.querySelectorAll<HTMLElement>("[data-monitor-row]") ?? [])].find(
      (row) => row.dataset.monitorRow === key,
    );
  const setDraft = (key: string, draft: string | null) =>
    setDrafts((all) => {
      const next = new Map(all);
      if (draft === null) next.delete(key);
      else next.set(key, draft);
      return next;
    });

  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (event.defaultPrevented || event.isComposing || event.repeat) return;
    if (event.metaKey || event.ctrlKey || event.altKey || current === null) return;
    // Beside other panels, the keys belong to the one in use.
    if (list.current?.closest("[data-workspace-panel]:not([data-workspace-focused])")) return;
    const target = event.target instanceof HTMLElement ? event.target : null;
    if (target?.closest("input, textarea, select, [contenteditable]:not([contenteditable=false])"))
      return;
    // An open menu or dialog takes the key for itself.
    if (isOverlayOpen()) return;
    const node = rows.find((row) => row.key === current)!;
    const key = event.key.toLowerCase();
    if (key === "j" || key === "k") {
      const at = keys.indexOf(current) + (key === "j" ? 1 : -1);
      const next = keys[Math.max(0, Math.min(at, keys.length - 1))]!;
      choose(next);
      const row = rowElement(next);
      row?.focus({ preventScroll: true });
      row?.scrollIntoView({ block: "nearest" });
    } else if (key === "e" && canDismiss(node)) {
      choose(current);
      seen([node]);
    } else if (key === "r") {
      const reply = rowElement(current)?.querySelector<HTMLElement>("button[aria-expanded]");
      if (!reply || drafts.has(current)) return;
      reply.click();
    } else if (key === "enter" && !target?.closest("button, a, summary")) onOpen(current);
    else return;
    event.preventDefault();
  });
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- The keys must work wherever the focus is, so they listen on the window.
  useEffect(() => {
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const controls = (node: AgentNode): RowControls => ({
    isCurrent: node.key === current,
    now,
    draft: drafts.get(node.key) ?? null,
    onDraft: (draft) => setDraft(node.key, draft),
    onChoose: () => choose(node.key),
    onOpen: () => onOpen(node.key),
    onSeen: () => {
      choose(node.key);
      seen([node]);
    },
  });
  const restCount = tiers.rest.reduce((sum, team) => sum + team.agents.length, 0);

  return (
    <div
      ref={list}
      data-observatory-monitor
      className="min-h-0 flex-1 overflow-y-auto scrollbar-gutter-both"
    >
      <div className="mx-auto flex max-w-4xl flex-col gap-6 px-4 py-5">
        <Tier title="Cần anh" count={tiers.need.length} empty="Không có gì cần anh." isUrgent>
          {tiers.need.map((node) => (
            <NeedRow key={node.key} node={node} {...controls(node)} />
          ))}
        </Tier>
        <Tier
          title="Mới xong, chưa xem"
          count={tiers.fresh.length}
          empty="Anh đã xem hết."
          action={
            tiers.fresh.length > 1 ? (
              <Button size="xs" variant="outline" onClick={() => seen(tiers.fresh)}>
                Đã xem hết
              </Button>
            ) : null
          }
        >
          {tiers.fresh.map((node) => (
            <FreshRow
              key={node.key}
              node={node}
              reply={props.replyOf(node.key)}
              {...controls(node)}
            />
          ))}
        </Tier>
        <Tier title="Đang làm" count={tiers.working.length} empty="Không có agent nào đang chạy.">
          {tiers.working.map((node) => {
            const subagents = node.thread.runningSubagentCount ?? 0;
            return (
              <li
                key={node.key}
                data-tier="working"
                className="flex items-center gap-3 px-3.5 py-2 text-sm not-first:border-t"
              >
                <PixelAvatar look={node.look} mood="working" className="size-6" />
                <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2">
                  <AgentLink node={node} onOpen={() => onOpen(node.key)} />
                  <span className="min-w-0 flex-1 truncate text-muted-foreground" dir="auto">
                    {subagents > 0
                      ? `Chờ ${subagents} subagent`
                      : (props.doingOf(node.key) ?? node.status.label)}
                  </span>
                  <RowMeta node={node} now={now} />
                </div>
              </li>
            );
          })}
        </Tier>
        {restCount > 0 ? (
          <details>
            <summary className="cursor-pointer rounded-sm font-medium text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset">
              Còn lại{" "}
              <span className="font-normal text-muted-foreground tabular-nums">
                {restCount}, xếp theo đội
              </span>
            </summary>
            {tiers.rest.map(({ team, agents }) => (
              <div
                key={team}
                className="flex gap-4 border-b py-2.5 text-sm max-sm:flex-col max-sm:gap-1"
              >
                <h3 className="w-28 shrink-0 truncate text-muted-foreground">{team}</h3>
                <ul className="flex min-w-0 flex-wrap gap-x-4 gap-y-2">
                  {agents.map((node) => (
                    <li
                      key={node.key}
                      data-tier="rest"
                      className="flex min-w-0 max-w-72 items-center gap-1.5"
                    >
                      <PixelAvatar look={node.look} className="size-4.5" />
                      <AgentLink node={node} onOpen={() => onOpen(node.key)} />
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </details>
        ) : null}
        <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-muted-foreground text-xs max-sm:hidden">
          <span>
            <Kbd>J</Kbd> <Kbd>K</Kbd> chuyển dòng
          </span>
          <span>
            <Kbd>Enter</Kbd> mở thread
          </span>
        </p>
      </div>
    </div>
  );
}
