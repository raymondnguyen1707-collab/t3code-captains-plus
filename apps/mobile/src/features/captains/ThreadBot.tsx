import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";

import { agentStateOf, MOODS } from "./agents.logic";
import { hourOf } from "./light";
import { Bot, botOf } from "./Scene";

/** The bot of a thread at the top of its chat: it hops while it works and turns to him when it waits. */
export const ThreadBot = (props: {
  readonly thread: EnvironmentThreadShell;
  readonly at: string;
}) => (
  <Bot
    bot={botOf(props.thread)}
    unit={2.4}
    mood={MOODS[agentStateOf(props.thread)]}
    hour={hourOf(new Date(props.at))}
    style={{ width: 44, height: 44 }}
  />
);
