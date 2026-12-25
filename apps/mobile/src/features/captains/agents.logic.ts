/* oxlint-disable t3code/no-untranslated-copy -- This belongs to a personal fork and is Vietnamese by design. */
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import { effectiveSnoozed } from "@t3tools/client-runtime/state/thread-settled";
import {
  hasUnseenCompletion,
  resolveThreadListStatus,
} from "@t3tools/client-runtime/state/thread-status";
import { isListedThreadLineage } from "@t3tools/contracts";

export type AgentState = "waiting" | "working" | "done" | "resting";
export const agentStateOf = (thread: EnvironmentThreadShell): AgentState => {
  switch (resolveThreadListStatus(thread)) {
    case "approval":
    case "input":
    case "action":
    case "request":
    case "limited":
      return "waiting";
    case "preparing":
    case "working":
    case "waiting":
      return "working";
    case "failed":
      return hasUnseenCompletion(thread) ? "waiting" : "resting";
    default:
      return hasUnseenCompletion(thread) ? "done" : "resting";
  }
};

/** How the bot of a thread carries itself. */
export const MOODS = {
  waiting: "attention",
  working: "working",
  done: "idle",
  resting: "idle",
} as const satisfies Record<AgentState, string>;

export type Agents = Readonly<Record<AgentState, ReadonlyArray<EnvironmentThreadShell>>>;

/** The open threads by what they mean for him, the latest first. */
export function agentsOf(threads: ReadonlyArray<EnvironmentThreadShell>, now: string): Agents {
  const agents: Record<AgentState, EnvironmentThreadShell[]> = {
    waiting: [],
    working: [],
    done: [],
    resting: [],
  };
  const open = threads.filter(
    (thread) =>
      isListedThreadLineage(thread.lineage) &&
      thread.archivedAt === null &&
      thread.deletedAt === null &&
      thread.settledOverride !== "settled" &&
      !effectiveSnoozed(thread, { now }),
  );
  for (const thread of [...open].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)))
    agents[agentStateOf(thread)].push(thread);
  return agents;
}

export const agentKeyOf = (thread: Pick<EnvironmentThreadShell, "environmentId" | "id">) =>
  `${thread.environmentId}:${thread.id}`;

const NEAR = 3;
const FAR = 6;
export interface Place {
  readonly thread: EnvironmentThreadShell;
  readonly state: AgentState;
  readonly ring: 0 | 1 | 2;
}
/** Who stands where: the most urgent in the middle, the busy ones near, a few others further out. */
export function stageOf(agents: Agents): ReadonlyArray<Place> {
  const all = (["waiting", "working", "done", "resting"] as const).flatMap((state) =>
    agents[state].map((thread) => ({ thread, state })),
  );
  const [first, ...rest] = all;
  if (!first) return [];
  const isBusy = ({ state }: { readonly state: AgentState }) =>
    state === "waiting" || state === "working";
  const near = rest.filter(isBusy).slice(0, NEAR);
  const far = rest.filter((one) => !near.includes(one)).slice(0, FAR);
  return [
    { ...first, ring: 0 },
    ...near.map((one) => ({ ...one, ring: 1 as const })),
    ...far.map((one) => ({ ...one, ring: 2 as const })),
  ];
}

export function headlineOf(agents: Agents): { readonly title: string; readonly detail: string } {
  const [waiting, working] = [agents.waiting.length, agents.working.length];
  const resting = agents.done.length + agents.resting.length;
  return {
    title:
      waiting === 0
        ? "Không ai cần anh."
        : waiting === 1
          ? "Một agent cần anh."
          : `${waiting} agent cần anh.`,
    detail: [working > 0 ? `${working} đang làm` : "", resting > 0 ? `${resting} đang nghỉ` : ""]
      .filter(Boolean)
      .join(", "),
  };
}

const MINUTE = 60_000;
/** "vừa xong", "12 phút trước", "3 giờ trước", or the day. */
export function agoText(at: string, now: Date): string {
  const minutes = Math.floor((now.getTime() - Date.parse(at)) / MINUTE);
  if (minutes < 1) return "vừa xong";
  if (minutes < 60) return `${minutes} phút trước`;
  if (minutes < 24 * 60) return `${Math.floor(minutes / 60)} giờ trước`;
  return `${Math.floor(minutes / (24 * 60))} ngày trước`;
}
export function doingText(thread: EnvironmentThreadShell, state: AgentState, now: Date): string {
  if (state === "waiting") {
    if (thread.hasPendingApprovals) return "Chờ anh duyệt một bước";
    if (thread.hasPendingUserInput) return "Chờ anh trả lời";
    return "Đang vướng, cần anh xem";
  }
  const ago = agoText(thread.updatedAt, now);
  if (state === "working") return "Đang làm";
  return state === "done" ? `Có kết quả mới, ${ago}` : `Nghỉ, ${ago}`;
}

/** Shown in full or not at all: he must never slide on something he could not read. */
const READABLE = 180;
export function slideTextOf(approval: {
  readonly detail?: string | undefined;
  readonly reason?: string | undefined;
  readonly options?: ReadonlyArray<unknown> | undefined;
  readonly fullAccessOverride?: unknown;
  readonly pushHooks?: unknown;
  readonly responseCapability: string;
}): string | null {
  const text = [approval.reason, approval.detail].filter(Boolean).join("\n").trim();
  const isPlain =
    approval.responseCapability === "live" &&
    (approval.options?.length ?? 0) === 0 &&
    approval.fullAccessOverride === undefined &&
    approval.pushHooks === undefined;
  return isPlain && text !== "" && text.length <= READABLE && text.split("\n").length <= 5
    ? text
    : null;
}

export interface Choice {
  readonly questionId: string;
  readonly question: string;
  readonly options: ReadonlyArray<{
    readonly answer: string;
    readonly label: string;
    readonly detail: string | null;
  }>;
}
const MOST_OPTIONS = 4;
const OPTION_LENGTH = 90;
/** A question he can answer with one tap, or null when it needs the whole chat to be understood. */
export function choiceOf(request: {
  readonly responseCapability: string;
  readonly questions: ReadonlyArray<{
    readonly id: string;
    readonly question: string;
    readonly multiSelect: boolean;
    readonly options: ReadonlyArray<{
      readonly label: string;
      readonly description: string;
      readonly value?: string | undefined;
      readonly preview?: string | undefined;
    }>;
  }>;
}): Choice | null {
  const [first, ...more] = request.questions;
  if (!first || more.length > 0 || first.multiSelect) return null;
  const { id, question, options } = first;
  const isPlain =
    request.responseCapability !== "not_resumable" &&
    question.length <= READABLE &&
    options.length >= 2 &&
    options.length <= MOST_OPTIONS &&
    options.every(
      (option) =>
        option.preview === undefined &&
        option.label.length <= OPTION_LENGTH &&
        option.description.length <= OPTION_LENGTH,
    );
  return isPlain
    ? {
        questionId: id,
        question,
        options: options.map((option) => ({
          answer: option.value ?? option.label.trim(),
          label: option.label,
          detail: option.description === option.label ? null : option.description,
        })),
      }
    : null;
}
