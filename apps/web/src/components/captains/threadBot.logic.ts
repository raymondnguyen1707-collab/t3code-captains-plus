import type { ThreadListStatus } from "@t3tools/client-runtime/state/thread-status";

import type { CaptainLook, CaptainPresence } from "./captains.logic";

export { lookFor, threadLook } from "@t3tools/shared/threadBots";

/** Looks the user chose for threads, by thread id. */
export type ChosenLooks = Readonly<Record<string, CaptainLook>>;

/** What a thread row's status means for its bot. */
export function botPresence(status: ThreadListStatus, isUnread: boolean): CaptainPresence {
  switch (status) {
    case "approval":
    case "input":
    case "action":
    case "request":
      return "attention";
    case "preparing":
    case "working":
      return "working";
    default:
      return isUnread ? "unread" : "idle";
  }
}
