import type { VoiceInputPhase } from "@t3tools/client-runtime/voice-input";

/** How far the finger moves off the button before letting go drops the words, in points. */
const AWAY = 90;
export const isAwayAt = (x: number, y: number) => {
  "worklet";
  return Math.hypot(x, y) > AWAY;
};

/** What letting go means. Nothing leaves the phone unless he was heard and stayed on the button. */
export function endOf(phase: VoiceInputPhase, isAway: boolean): "send" | "drop" | "short" {
  if (isAway) return "drop";
  if (phase === "preparing") return "short";
  return phase === "recording" || phase === "transcribing" || phase === "post-processing"
    ? "send"
    : "drop";
}

interface Item {
  readonly type: string;
  readonly status?: string | undefined;
  readonly messageId?: string | null | undefined;
  readonly runId?: string | null | undefined;
  readonly text?: string | undefined;
}
interface Run {
  readonly runId: string;
  readonly status: string;
  readonly completedAt: unknown;
}
/**
 * Whether the run that took his message ended without completing. What it wrote is then progress,
 * not an answer: Claude does not mark which is which.
 */
export const isUnfinished = (items: ReadonlyArray<Item>, messageId: string, run: Run | null) =>
  run !== null &&
  run.completedAt !== null &&
  run.status !== "completed" &&
  items.some(
    (item) =>
      item.type === "user_message" && item.messageId === messageId && item.runId === run.runId,
  );

/** The latest finished answer that came after his message, or null while there is none. */
export function replyTo(items: ReadonlyArray<Item>, messageId: string): string | null {
  const asked = items.findIndex(
    (item) => item.type === "user_message" && item.messageId === messageId,
  );
  if (asked < 0) return null;
  const answer = items
    .slice(asked + 1)
    .findLast((item) => item.type === "assistant_message" && item.status === "completed");
  return answer?.text?.trim() || null;
}
