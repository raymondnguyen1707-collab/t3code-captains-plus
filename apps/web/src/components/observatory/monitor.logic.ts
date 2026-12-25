import type { ThreadPendingUserInput } from "@t3tools/client-runtime/state/thread-requests";

import { activityOf } from "../captains/captains.logic";
import { type AgentNode, groupLabelOf } from "./observatory.logic";

/** What the user reads top to bottom. Every agent but the subagents is in exactly one of these. */
export interface Tiers {
  /** Waits for the user: a question, an approval, or an agent that stopped on an error. */
  readonly need: ReadonlyArray<AgentNode>;
  /** Finished since the user last looked. */
  readonly fresh: ReadonlyArray<AgentNode>;
  readonly working: ReadonlyArray<AgentNode>;
  /** Everyone else, by team. */
  readonly rest: ReadonlyArray<{
    readonly team: string;
    readonly agents: ReadonlyArray<AgentNode>;
  }>;
}

const teamOf = (node: AgentNode) =>
  node.kind === "chief" || node.kind === "captain"
    ? "Captain"
    : (groupLabelOf(node.thread) ?? "Không thuộc nhóm");

/** When the state a row shows began, as an ISO time. */
export function sinceOf({ thread, status }: AgentNode): string {
  if (status.tone === "attention") {
    const asked = thread.pendingUserInputAt;
    return asked ?? thread.latestRun?.startedAt ?? activityOf(thread);
  }
  if (status.tone === "working" || status.tone === "waiting")
    return thread.runtime?.activityStartedAt ?? thread.latestRun?.startedAt ?? activityOf(thread);
  return activityOf(thread);
}

/** A subagent's requests show on the thread that started it, so subagents get no row. */
export function tiersOf(agents: Iterable<AgentNode>): Tiers {
  const need: AgentNode[] = [];
  const fresh: AgentNode[] = [];
  const working: AgentNode[] = [];
  const teams = new Map<string, AgentNode[]>();
  for (const node of agents) {
    if (node.kind === "subagent") continue;
    const { tone } = node.status;
    if (tone === "attention" || tone === "failed") need.push(node);
    else if (tone === "working" || tone === "waiting") working.push(node);
    // Captains read their own crew's replies, so those do not wait for the user.
    else if (tone === "done" && node.isUnseen && !node.isCrew) fresh.push(node);
    else teams.set(teamOf(node), [...(teams.get(teamOf(node)) ?? []), node]);
  }
  const newest = (a: AgentNode, b: AgentNode) => sinceOf(b).localeCompare(sinceOf(a));
  return {
    need: need.toSorted(
      (a, b) =>
        Number(a.status.tone === "failed") - Number(b.status.tone === "failed") || newest(a, b),
    ),
    fresh: fresh.toSorted(newest),
    working: working.toSorted((a, b) => newest(b, a)),
    rest: [...teams].map(([team, members]) => ({ team, agents: members })),
  };
}

/** The row the keys act on: the chosen one, or what took its place when it left the list. */
export function currentRow(
  keys: ReadonlyArray<string>,
  chosen: { readonly key: string; readonly index: number } | null,
): string | null {
  if (chosen === null) return keys[0] ?? null;
  if (keys.includes(chosen.key)) return chosen.key;
  return keys[Math.min(chosen.index, keys.length - 1)] ?? null;
}

export function agoLabel(since: string, now: number): string {
  const minutes = Math.floor((now - Date.parse(since)) / 60_000);
  if (!(minutes >= 1)) return "vừa mới";
  if (minutes < 60) return `${minutes} phút`;
  if (minutes < 24 * 60) return `${Math.floor(minutes / 60)} giờ`;
  return `${Math.floor(minutes / (24 * 60))} ngày`;
}

/** A single question a click or one line can answer. Anything longer needs the thread's own form. */
export function quickQuestion(inputs: ReadonlyArray<ThreadPendingUserInput>) {
  const [request, ...others] = inputs;
  if (!request || others.length > 0 || request.responseCapability === "not_resumable") return null;
  const [question, ...more] = request.questions;
  if (!question || more.length > 0 || question.multiSelect) return null;
  return { request, question };
}

/** An open menu or dialog takes the keys for itself. A toast has the dialog role too, but does not. */
export const isOverlayOpen = () =>
  document.querySelector(
    '[role="dialog"]:not([data-slot="toast-portal"] *), [role="menu"], [role="listbox"]',
  ) !== null;
