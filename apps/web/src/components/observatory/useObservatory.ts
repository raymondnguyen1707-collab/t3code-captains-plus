import { useAtomValue } from "@effect/atom-react";
import { parseScopedThreadKey } from "@t3tools/client-runtime/environment";
import { Atom } from "effect/reactivity";

import { useNowMinute } from "../../hooks/useNowMinute";
import { useQuietThreadShells } from "../../state/entities";
import { environmentThreadDetails, environmentThreadShells } from "../../state/threads";
import { useLastVisited } from "../captains/CaptainSidebar";
import { threadKeyOf } from "../captains/captains.logic";
import {
  type Activity,
  activitiesOf,
  type CurrentTask,
  currentTask,
  type Exchange,
  exchangesOf,
  mergeExchanges,
  startersOf,
} from "./activity.logic";
import { useChosenLooks } from "../captains/sidebarOptions";
import {
  type AgentGraph,
  type AgentNode,
  type AgentTone,
  buildGraph,
  streamedKeys,
} from "./observatory.logic";

interface AgentEvents {
  readonly activities: ReadonlyArray<Activity>;
  readonly exchanges: ReadonlyArray<Exchange>;
  readonly task: CurrentTask;
}

interface RuntimeEvents {
  /** Everything that is known of each agent, by thread key. Agents over the stream limit are not in it. */
  readonly events: ReadonlyMap<string, AgentEvents>;
  /** All agents' lines, newest first. */
  readonly feed: ReadonlyArray<Activity>;
  /** All messages and tasks between threads, newest first. */
  readonly exchanges: ReadonlyArray<Exchange>;
}

const MAX_FEED = 150;

/** Titles by thread key. The thread list changes with every status, titles rarely. */
let lastTitles = "";
let lastNames: ReadonlyMap<string, string> = new Map();
const threadNamesAtom = Atom.make((get) => {
  const titles = get(environmentThreadShells.quietThreadShellsAtom).map(
    (thread) => [threadKeyOf(thread), thread.title] as const,
  );
  const key = JSON.stringify(titles);
  if (key !== lastTitles) {
    lastTitles = key;
    lastNames = new Map(titles);
  }
  return lastNames;
}).pipe(Atom.withLabel("observatory-thread-names"));

/** One thread's items in Vietnamese. Holds through streamed text, and drops its stream when unused. */
const agentEventsAtom = Atom.family((agent: string) =>
  Atom.make((get): AgentEvents => {
    const ref = parseScopedThreadKey(agent)!;
    const items = get(environmentThreadDetails.timelineVisibleTurnItemsAtom(ref));
    const names = get(threadNamesAtom);
    const keyOf = (id: string) => `${ref.environmentId}:${id}`;
    return {
      activities: activitiesOf(agent, items, (id) => names.get(keyOf(id)) ?? null),
      exchanges: exchangesOf(agent, items, keyOf),
      task: currentTask(items),
    };
  }).pipe(Atom.setIdleTTL(0), Atom.withLabel(`observatory-agent:${agent}`)),
);

const runtimeEventsAtom = Atom.family((agents: string) =>
  Atom.make((get): RuntimeEvents => {
    const events = new Map(
      agents === "" ? [] : agents.split("\n").map((key) => [key, get(agentEventsAtom(key))]),
    );
    const all = [...events.values()];
    return {
      events,
      feed: all
        .flatMap((each) => each.activities)
        .toSorted((a, b) => b.at - a.at)
        .slice(0, MAX_FEED),
      exchanges: mergeExchanges(all.flatMap((each) => each.exchanges)),
    };
  }).pipe(Atom.setIdleTTL(0), Atom.withLabel("observatory-events")),
);

export interface Observatory extends RuntimeEvents {
  /** What the canvas shows. */
  readonly graph: AgentGraph;
  /** Every agent, shown or not, by thread key. */
  readonly agents: ReadonlyMap<string, AgentNode>;
  readonly nameOf: (key: string) => string | null;
}

export function useObservatory(
  /** The states to show, or none for all. */
  tones: ReadonlySet<AgentTone> | null,
  keepsLeaders: boolean,
  selected: string | null,
): Observatory {
  const threads = useQuietThreadShells();
  const lastVisited = useLastVisited();
  const now = `${useNowMinute()}:00.000Z`;
  const names = useAtomValue(threadNamesAtom);
  // The thread list says which agents there are; their events then say who started whom.
  const { looks } = useChosenLooks();
  const listed = buildGraph(threads, { now, lastVisited });
  const runtime = useAtomValue(runtimeEventsAtom(streamedKeys(listed, selected).join("\n")));
  const known = { now, lastVisited, looks, startedBy: startersOf(runtime.exchanges) };
  const whole = buildGraph(threads, known);
  const graph = tones ? buildGraph(threads, { ...known, tones, keepsLeaders }) : whole;
  const agents = new Map(
    whole.nodes.flatMap((node) => (node.type === "agent" ? [[node.key, node] as const] : [])),
  );
  return { ...runtime, graph, agents, nameOf: (key) => names.get(key) ?? null };
}
