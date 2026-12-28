import { threadBotStatus } from "@t3tools/client-runtime/state/thread-status";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";

import { useNowMinute } from "../../hooks/useNowMinute";
import { moodOf } from "./CaptainCard";
import { activityOf, type CaptainLook, type CaptainPresence } from "./captains.logic";
import { PixelAvatar } from "./PixelAvatar";
import { threadLook } from "./threadBot.logic";

/** Every thread is an agent with a bot of its own, which acts out what the thread is doing. */
export function ThreadBot(props: {
  readonly thread: EnvironmentThreadShell;
  readonly chosen: CaptainLook | undefined;
  readonly presence: CaptainPresence;
  readonly moves: boolean;
  readonly className?: string;
}) {
  const now = Date.parse(`${useNowMinute()}:00.000Z`);
  return (
    <PixelAvatar
      status={threadBotStatus(props.thread)}
      look={threadLook(props.thread, props.chosen)}
      mood={props.moves ? moodOf(props.presence, activityOf(props.thread), now) : undefined}
      {...(props.className ? { className: props.className } : {})}
    />
  );
}
