import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import {
  hasUnseenCompletion,
  resolveThreadListRowStatus,
} from "@t3tools/client-runtime/state/thread-status";
import { effectiveSnoozed } from "@t3tools/client-runtime/state/thread-settled";
import { isListedThreadLineage, type ThreadId } from "@t3tools/contracts";

import {
  captainAlias,
  activityOf,
  type CaptainLook,
  parseCaptainGroupName,
  partitionSidebar,
  sectionNameOf,
  threadKeyOf,
} from "../captains/captains.logic";
import { type ChosenLooks, threadLook } from "../captains/threadBot.logic";

/*
 * The graph is read from the thread list: captains lead their own thread group, workers are
 * the open threads in it, and subagents point at their parent through their lineage. Captains may
 * file the threads they start under a project's group instead; runtime events tell who started those.
 */

type Thread = EnvironmentThreadShell;

/** Every agent has exactly one of these. The first that fits wins, so they are listed by urgency. */
export const TONES = ["attention", "failed", "working", "waiting", "done", "idle"] as const;
export type AgentTone = (typeof TONES)[number];
export const TONE_LABEL: Readonly<Record<AgentTone, string>> = {
  attention: "Cần anh",
  failed: "Kẹt",
  working: "Đang làm",
  waiting: "Chờ kết quả",
  done: "Xong lượt",
  idle: "Nghỉ",
};
export interface AgentStatus {
  readonly tone: AgentTone;
  /** What exactly, within the tone. */
  readonly label: string;
}

export type AgentKind = "chief" | "captain" | "worker" | "subagent";

export interface AgentNode {
  readonly type: "agent";
  readonly key: string;
  readonly kind: AgentKind;
  readonly thread: Thread;
  readonly name: string;
  readonly role: string;
  readonly look: CaptainLook;
  readonly status: AgentStatus;
  /** Finished since the user last opened it. */
  readonly isUnseen: boolean;
  /** Works for a captain, who reads its replies. */
  readonly isCrew: boolean;
}

/** Open threads that no captain leads, gathered under the group they are filed in. */
export interface GroupNode {
  readonly type: "group";
  readonly key: string;
  readonly name: string;
  readonly count: number;
}

export type GraphNode = AgentNode | GroupNode;

export interface GraphEdge {
  readonly from: string;
  readonly to: string;
  readonly kind: "org" | "delegation" | "group";
}

export interface AgentGraph {
  readonly nodes: ReadonlyArray<GraphNode>;
  readonly edges: ReadonlyArray<GraphEdge>;
}

const UNGROUPED = "Không thuộc nhóm";
export const KIND_LABEL: Readonly<Record<AgentKind, string>> = {
  chief: "Chief",
  captain: "Captain",
  worker: "Worker",
  subagent: "Subagent",
};

const status = (tone: AgentTone, label: string): AgentStatus => ({ tone, label });

export function agentStatus(thread: Thread, lastVisitedAt?: string | undefined): AgentStatus {
  switch (resolveThreadListRowStatus({ ...thread, lastVisitedAt })) {
    case "approval":
      return status("attention", "Chờ duyệt");
    case "input":
      return status("attention", "Chờ trả lời");
    case "action":
    case "request":
      return status("attention", "Cần bạn xử lý");
    case "limited":
      return status("failed", "Hết hạn mức");
    case "failed":
      return status("failed", "Lỗi");
    case "preparing":
      return status("working", "Đang chuẩn bị");
    case "working":
      return status("working", "Đang làm");
    case "waiting":
      return status("waiting", "Chờ kết quả");
    case "connecting":
    case "reconnecting":
      return status("idle", "Đang kết nối");
    case "offline":
      return status("failed", "Ngoại tuyến");
    default:
      if (thread.latestRun?.status === "interrupted" || thread.latestRun?.status === "cancelled")
        return status("idle", "Đã dừng");
      // The thread list lets a failure go once it was opened.
      if (thread.latestRun?.status === "failed") return status("idle", "Lỗi đã xem");
      return thread.latestRun?.status === "completed"
        ? status("done", "Xong lượt")
        : status("idle", "Sẵn sàng");
  }
}

/** How long a finished subagent stays in the graph. */
const SUBAGENT_LINGER_MS = 60 * 60 * 1000;

const isChief = (title: string) => /^chief\b/iu.test(captainAlias(title).trim());

const isLoose = (thread: Thread, now: string) =>
  !thread.group &&
  thread.archivedAt === null &&
  thread.deletedAt === null &&
  thread.settledOverride !== "settled" &&
  isListedThreadLineage(thread.lineage) &&
  thread.delegatedFrom == null &&
  !effectiveSnoozed(thread, { now });

export function buildGraph(
  threads: ReadonlyArray<Thread>,
  options: {
    readonly now: string;
    readonly lastVisited?: (thread: Thread) => string | undefined;
    readonly looks?: ChosenLooks;
    /** Who started a thread, by thread key. */
    readonly startedBy?: ReadonlyMap<string, string>;
    /** Keeps only agents in these states. */
    readonly tones?: ReadonlySet<AgentTone>;
    /** With `tones`, also keeps the whole line of command above each. Subagents' parents always stay. */
    readonly keepsLeaders?: boolean;
  },
): AgentGraph {
  const { captains, sections } = partitionSidebar(threads, {
    now: options.now,
    showsInWorking: () => false,
  });
  const nodes = new Map<string, GraphNode>();
  const edges: GraphEdge[] = [];
  const add = (
    thread: Thread,
    kind: AgentKind,
    more: {
      readonly role?: string;
      readonly look?: CaptainLook;
      readonly isCrew?: boolean;
    } = {},
  ) => {
    const key = threadKeyOf(thread);
    const lastVisitedAt = options.lastVisited?.(thread);
    nodes.set(key, {
      type: "agent",
      key,
      kind,
      thread,
      name: thread.title,
      role: more.role ?? "",
      look: more.look ?? threadLook(thread, options.looks?.[thread.id]),
      status: agentStatus(thread, lastVisitedAt),
      isUnseen: hasUnseenCompletion({ ...thread, lastVisitedAt }),
      isCrew: more.isCrew ?? false,
    });
    return key;
  };

  const chief = captains.find((captain) => isChief(captain.thread.title)) ?? null;
  if (chief) add(chief.thread, "chief", chief);
  for (const captain of captains) {
    if (captain !== chief) add(captain.thread, "captain", captain);
    if (chief && captain !== chief) edges.push({ from: chief.key, to: captain.key, kind: "org" });
    for (const worker of captain.workers)
      edges.push({
        from: captain.key,
        to: add(worker, "worker", { isCrew: true, look: captain.look }),
        kind: "delegation",
      });
  }

  const starterOf = (thread: Thread) => options.startedBy?.get(threadKeyOf(thread));
  const loose = threads.filter((thread) => isLoose(thread, options.now));
  const uncaptained = [...sections.flatMap((section) => section.threads), ...loose];
  const open = new Set([...nodes.keys(), ...uncaptained.map(threadKeyOf)]);
  /** Whoever started a thread leads it, wherever the thread is filed. */
  const leaderOf = (thread: Thread) => {
    const key = threadKeyOf(thread);
    const leader = starterOf(thread);
    if (!leader || !open.has(leader)) return null;
    // Two threads that started each other would hang from nothing.
    for (let above: string | undefined = leader, steps = 0; above; steps++) {
      if (above === key || steps > open.size) return null;
      above = options.startedBy?.get(above);
    }
    return leader;
  };
  const addGroup = (id: string, name: string, threadsIn: ReadonlyArray<Thread>) => {
    const members = threadsIn.filter((thread) => {
      const leader = leaderOf(thread);
      if (leader) edges.push({ from: leader, to: add(thread, "worker"), kind: "delegation" });
      return !leader;
    });
    if (members.length === 0) return;
    const key = `group:${id}`;
    nodes.set(key, { type: "group", key, name, count: members.length });
    for (const thread of members)
      edges.push({ from: key, to: add(thread, "worker"), kind: "group" });
  };
  for (const section of sections) addGroup(section.key, section.name, section.threads);
  addGroup("", UNGROUPED, loose);

  // Subagents can start subagents, so keep going until a pass finds none.
  let waiting = threads.filter(
    (thread) =>
      thread.lineage.relationshipToParent === "subagent" &&
      thread.archivedAt === null &&
      thread.deletedAt === null &&
      (isActive(agentStatus(thread)) ||
        Date.parse(options.now) - Date.parse(activityOf(thread)) < SUBAGENT_LINGER_MS),
  );
  for (;;) {
    const rest = waiting.filter((thread) => {
      const parentId = thread.lineage.parentThreadId;
      const from = parentId && keyFor(thread, parentId);
      if (!from || !nodes.has(from)) return true;
      const parent = nodes.get(from)!;
      const look = parent.type === "agent" ? { look: parent.look } : {};
      edges.push({ from, to: add(thread, "subagent", look), kind: "delegation" });
      return false;
    });
    if (rest.length === waiting.length) break;
    waiting = rest;
  }

  const { tones, keepsLeaders } = options;
  if (!tones) return { nodes: [...nodes.values()], edges };
  const parentOf = new Map(edges.map((edge) => [edge.to, edge.from]));
  const kept = new Set<string>();
  for (const node of nodes.values()) {
    if (node.type === "group" || !tones.has(node.status.tone)) continue;
    for (let key: string | undefined = node.key; key !== undefined; key = parentOf.get(key)) {
      kept.add(key);
      const at = nodes.get(key)!;
      if (!keepsLeaders && at.type === "agent" && at.kind !== "subagent") break;
    }
  }
  return {
    nodes: [...nodes.values()].filter((node) => kept.has(node.key)),
    edges: edges.filter((edge) => kept.has(edge.from) && kept.has(edge.to)),
  };
}

/** The key of another thread on the same machine as `thread`. */
export const keyFor = (thread: Pick<Thread, "environmentId">, id: ThreadId | string) =>
  threadKeyOf({ environmentId: thread.environmentId, id: id as ThreadId });

export const isActive = (value: AgentStatus) =>
  value.tone === "working" || value.tone === "waiting" || value.tone === "attention";

export const groupLabelOf = (thread: Thread) => (thread.group ? sectionNameOf(thread.group) : null);

/** Captains go by their sidebar section, and everyone else by the captain or section above. */
export function teamNameOf({ kind, thread }: AgentNode): string {
  if (kind !== "chief" && kind !== "captain") return groupLabelOf(thread) ?? UNGROUPED;
  return (thread.group && parseCaptainGroupName(thread.group.name).section) ?? KIND_LABEL.captain;
}

export const NODE_WIDTH = 220;
export const NODE_HEIGHT = 74;

export interface Point {
  readonly x: number;
  readonly y: number;
}
export interface Box extends Point {
  readonly width: number;
  readonly height: number;
}
export interface Zone extends Box {
  readonly key: string;
  readonly name: string;
  readonly count: number;
}
export interface Fold {
  readonly count: number;
  readonly isOpen: boolean;
}
export interface GraphLayout {
  readonly places: ReadonlyMap<string, Box>;
  /** The areas behind the cards. */
  readonly zones: ReadonlyArray<Zone>;
  /** The cards that have threads folded into them. */
  readonly folds?: ReadonlyMap<string, Fold>;
  /** The fixed lines of the tree: the chief to each column, and each card to its threads. */
  readonly links?: ReadonlyArray<string>;
  readonly width: number;
  readonly height: number;
}

const ZONE_GAP = 14;
const ZONE_PAD = 12;
const ZONE_HEAD = 34;
const TREE_GAP = 8;
const TREE_PAD = 8;
const TREE_INDENT = 24;
/** Extra room between one captain's threads and the next captain. */
const TREE_FAMILY_GAP = 10;
/** Room between the chief and the columns for the line that joins them. */
const TREE_DROP = 40;
const TREE_MIN_WIDTH = 180;

/**
 * The chief on top and a column for each sidebar section below, side by side. A captain's threads
 * fold into its card, and open by themselves while one of them is at work or needs the user.
 */
export function layoutGraph(
  graph: AgentGraph,
  options: {
    readonly width?: number;
    /** The folds the user set by hand. */
    readonly folds?: ReadonlyMap<string, boolean>;
    /** Its fold opens, so the selected card is there to look at. */
    readonly selected?: string | null;
  } = {},
): GraphLayout {
  const nodes = new Map(graph.nodes.map((node) => [node.key, node]));
  const children = new Map<string, string[]>();
  const parentOf = new Map<string, string>();
  for (const edge of graph.edges) {
    children.set(edge.from, [...(children.get(edge.from) ?? []), edge.to]);
    parentOf.set(edge.to, edge.from);
  }
  const kindOf = (key: string) => {
    const node = nodes.get(key);
    return node?.type === "agent" ? node.kind : "group";
  };
  const roots = graph.nodes.map((node) => node.key).filter((key) => !parentOf.has(key));
  const chief = roots.find((key) => kindOf(key) === "chief");
  const under = chief === undefined ? [] : (children.get(chief) ?? []);
  const heads = [
    ...under.filter((key) => kindOf(key) === "captain"),
    ...roots.filter((key) => key !== chief),
  ];

  /** Everyone below a card, however deep. */
  const crewOf = (key: string, depth = 1): { key: string; depth: number }[] =>
    (children.get(key) ?? []).flatMap((child) =>
      kindOf(child) === "captain" ? [] : [{ key: child, depth }, ...crewOf(child, depth + 1)],
    );

  const columns = new Map<string, { section: string | null; heads: string[] }>();
  const addHead = (column: string, section: string | null, head: string) => {
    const at = columns.get(column) ?? { section, heads: [] };
    at.heads.push(head);
    columns.set(column, at);
  };
  // Captains without a section and the chief's own threads come first.
  if (chief !== undefined && crewOf(chief).length > 0)
    columns.set("", { section: null, heads: [] });
  const bySection: [string, string][] = [];
  for (const key of heads) {
    const node = nodes.get(key)!;
    if (node.type === "group") addHead(key, null, key);
    else if (node.kind !== "captain") addHead("", null, key);
    else {
      const name = teamNameOf(node);
      if (name === "Captain") addHead("", null, key);
      else bySection.push([name, key]);
    }
  }
  for (const [name, key] of bySection.toSorted((a, b) => a[0].localeCompare(b[0])))
    addHead(`section:${name}`, name, key);
  const ordered = [...columns].toSorted(
    ([a], [b]) =>
      Number(a !== "") - Number(b !== "") ||
      Number(a.startsWith("group:")) - Number(b.startsWith("group:")),
  );

  const count = Math.max(1, ordered.length);
  const room = ((options.width ?? 0) - (count - 1) * TREE_GAP) / count - TREE_PAD * 2;
  const cardWidth = Math.min(NODE_WIDTH, Math.max(TREE_MIN_WIDTH, room));
  const columnWidth = cardWidth + TREE_PAD * 2;
  const width = count * columnWidth + (count - 1) * TREE_GAP;
  const places = new Map<string, Box>();
  const folds = new Map<string, Fold>();
  const top = chief === undefined ? 0 : NODE_HEIGHT + TREE_DROP;
  const foldOf = (head: string) => {
    const crew = crewOf(head);
    if (crew.length === 0) return [];
    const isOpen =
      options.folds?.get(head) ??
      crew.some(({ key }) => {
        const node = nodes.get(key)!;
        return key === options.selected || (node.type === "agent" && isActive(node.status));
      });
    folds.set(head, { count: crew.length, isOpen });
    return isOpen ? crew : [];
  };

  const chiefCrew = chief === undefined ? [] : foldOf(chief);
  if (chief !== undefined)
    places.set(chief, {
      x: (width - cardWidth) / 2,
      y: 0,
      width: cardWidth,
      height: NODE_HEIGHT,
    });
  const zones: Zone[] = [];
  const middles: number[] = [];
  const branches: string[] = [];
  let height = chief === undefined ? 0 : NODE_HEIGHT;
  let index = 0;
  for (const [key, column] of ordered) {
    // A closed fold of the chief leaves its column with nothing in it.
    if (key === "" && column.heads.length === 0 && chiefCrew.length === 0) continue;
    const left = index++ * (columnWidth + TREE_GAP);
    let y = top + (column.section === null ? 0 : ZONE_HEAD);
    const put = (card: string, depth: number) => {
      const inset = Math.min(depth, 3) * TREE_INDENT;
      places.set(card, {
        x: left + TREE_PAD + inset,
        y,
        width: cardWidth - inset,
        height: NODE_HEIGHT,
      });
      y += NODE_HEIGHT + TREE_GAP;
    };
    if (key === "") for (const one of chiefCrew) put(one.key, one.depth);
    for (const [at, head] of column.heads.entries()) {
      if (at > 0) y += TREE_FAMILY_GAP;
      put(head, 0);
      for (const one of foldOf(head)) {
        put(one.key, one.depth);
        const parent = places.get(parentOf.get(one.key)!)!;
        const child = places.get(one.key)!;
        const rail = parent.x + TREE_INDENT / 2;
        branches.push(
          `M${rail} ${parent.y + parent.height}V${child.y + child.height / 2}H${child.x}`,
        );
      }
    }
    const bottom = y - TREE_GAP + (column.section === null ? 0 : TREE_PAD);
    if (column.section !== null)
      zones.push({
        key,
        name: column.section,
        count: column.heads.length,
        x: left,
        y: top,
        width: columnWidth,
        height: bottom - top,
      });
    middles.push(left + columnWidth / 2);
    height = Math.max(height, bottom);
  }
  const used = index === 0 ? cardWidth : index * columnWidth + (index - 1) * TREE_GAP;
  const links: string[] = [...branches];
  if (chief !== undefined) {
    const x = used / 2;
    places.set(chief, { ...places.get(chief)!, x: x - cardWidth / 2 });
    const bar = NODE_HEIGHT + TREE_DROP / 2;
    for (const middle of middles) links.push(`M${x} ${NODE_HEIGHT}V${bar}H${middle}V${top}`);
  }
  return { places, zones, folds, links, width: used, height };
}

const CARD_GAP = 10;
/** A subagent is only its avatar, in a row at the foot of the card of the agent it works for. */
export const SUBAGENT_SIZE = 28;
const SUBAGENT_GAP = 6;
const CARD_PAD = 12;

/** Captains in one zone, then a zone for each group of threads, on a grid that fills `width`. */
export function layoutTeam(graph: AgentGraph, width: number): GraphLayout {
  const parentOf = new Map(graph.edges.map((edge) => [edge.to, edge.from]));
  const nodes = new Map(graph.nodes.map((node) => [node.key, node]));
  const helpers = new Map<string, string[]>();
  const members = new Map<string, { name: string; keys: string[] }>();
  for (const node of graph.nodes) {
    if (node.type === "group") continue;
    if (node.kind === "subagent") {
      let host = node.key;
      for (;;) {
        const at = nodes.get(host);
        const above = parentOf.get(host);
        if (at?.type !== "agent" || at.kind !== "subagent" || above === undefined) break;
        host = above;
      }
      helpers.set(host, [...(helpers.get(host) ?? []), node.key]);
      continue;
    }
    const isLeader = node.kind !== "worker";
    // Sections of the same name are one section in the sidebar too.
    const name = teamNameOf(node);
    const key = `${isLeader ? "captains" : "zone"}:${name}`;
    const zone = members.get(key) ?? { name, keys: [] };
    zone.keys.push(node.key);
    members.set(key, zone);
  }

  const columns = Math.max(1, Math.min(6, Math.floor((width + ZONE_GAP) / (232 + ZONE_GAP))));
  const cell = Math.max(232, (width - (columns - 1) * ZONE_GAP) / columns);
  const span = (count: number) => count * cell + (count - 1) * ZONE_GAP;
  const zonesIn = [...members].map(([key, zone]) => {
    const across = Math.min(columns, zone.keys.length);
    const cardWidth = (span(across) - ZONE_PAD * 2 - (across - 1) * CARD_GAP) / across;
    const perRow = Math.floor(
      (cardWidth - CARD_PAD * 2 + SUBAGENT_GAP) / (SUBAGENT_SIZE + SUBAGENT_GAP),
    );
    const heightOf = (card: string) =>
      NODE_HEIGHT +
      Math.ceil((helpers.get(card)?.length ?? 0) / perRow) * (SUBAGENT_SIZE + SUBAGENT_GAP);
    const rows: { cards: string[]; height: number }[] = [];
    for (let at = 0; at < zone.keys.length; at += across) {
      const cards = zone.keys.slice(at, at + across);
      rows.push({ cards, height: Math.max(...cards.map(heightOf)) });
    }
    const height =
      ZONE_HEAD +
      rows.reduce((sum, row) => sum + row.height, 0) +
      (rows.length - 1) * CARD_GAP +
      ZONE_PAD;
    return {
      key,
      name: zone.name,
      count: zone.keys.length,
      across,
      cardWidth,
      perRow,
      heightOf,
      rows,
      height,
    };
  });
  // Captains stay on top, the one with no section first. The widest zones follow, and small ones
  // fill the space beside others.
  const rank = ({ key }: { key: string }) =>
    key === "captains:Captain" ? 0 : key.startsWith("captains:") ? 1 : 2;
  const ordered = zonesIn.toSorted((a, b) => rank(a) - rank(b) || b.across - a.across);
  const shelves: { used: number; zones: typeof zonesIn }[] = [];
  for (const zone of ordered) {
    const shelf = shelves.find((each) => each.used + zone.across <= columns);
    if (shelf) {
      shelf.used += zone.across;
      shelf.zones.push(zone);
    } else shelves.push({ used: zone.across, zones: [zone] });
  }

  const places = new Map<string, Box>();
  const zones: Zone[] = [];
  let top = 0;
  for (const shelf of shelves) {
    const height = Math.max(...shelf.zones.map((zone) => zone.height));
    let column = 0;
    for (const zone of shelf.zones) {
      const left = column * (cell + ZONE_GAP);
      column += zone.across;
      const { key, name, count } = zone;
      zones.push({ key, name, count, x: left, y: top, width: span(zone.across), height });
      let y = top + ZONE_HEAD;
      for (const row of zone.rows) {
        for (const [index, card] of row.cards.entries()) {
          const x = left + ZONE_PAD + index * (zone.cardWidth + CARD_GAP);
          places.set(card, { x, y, width: zone.cardWidth, height: zone.heightOf(card) });
          for (const [at, helper] of (helpers.get(card) ?? []).entries())
            places.set(helper, {
              x: x + CARD_PAD + (at % zone.perRow) * (SUBAGENT_SIZE + SUBAGENT_GAP),
              y:
                y + NODE_HEIGHT - 4 + Math.floor(at / zone.perRow) * (SUBAGENT_SIZE + SUBAGENT_GAP),
              width: SUBAGENT_SIZE,
              height: SUBAGENT_SIZE,
            });
        }
        y += row.height + CARD_GAP;
      }
    }
    top += height + ZONE_GAP;
  }
  return {
    places,
    zones,
    width: Math.max(0, ...zones.map((zone) => zone.x + zone.width)),
    height: Math.max(0, top - ZONE_GAP),
  };
}

/** A curve between the sides of two cards that face each other, or around within a column. */
export function edgePath(from: Box, to: Box): string {
  const y1 = from.y + from.height / 2;
  const y2 = to.y + to.height / 2;
  if (from.x < to.x + to.width && to.x < from.x + from.width) {
    const x1 = from.x + from.width;
    const x2 = to.x + to.width;
    const bend = Math.max(x1, x2) + 56;
    return `M${x1} ${y1}C${bend} ${y1} ${bend} ${y2} ${x2} ${y2}`;
  }
  const forward = from.x < to.x;
  const x1 = forward ? from.x + from.width : from.x;
  const x2 = forward ? to.x : to.x + to.width;
  const middle = (x1 + x2) / 2;
  return `M${x1} ${y1}C${middle} ${y1} ${middle} ${y2} ${x2} ${y2}`;
}

export interface Viewport extends Point {
  readonly scale: number;
}

export const MIN_SCALE = 0.3;
export const MAX_SCALE = 1.6;
const clampScale = (scale: number) => Math.min(MAX_SCALE, Math.max(MIN_SCALE, scale));

export function fitViewport(
  layout: Pick<GraphLayout, "width" | "height">,
  frame: { readonly width: number; readonly height: number },
): Viewport {
  const margin = 32;
  const scale = Math.min(
    1,
    clampScale(
      Math.min(
        (frame.width - margin * 2) / Math.max(1, layout.width),
        (frame.height - margin * 2) / Math.max(1, layout.height),
      ),
    ),
  );
  return {
    scale,
    x: Math.max(margin, (frame.width - layout.width * scale) / 2),
    y: Math.max(margin, (frame.height - layout.height * scale) / 2),
  };
}

/** The team fills the width, so it only shrinks a little to fit the height. The rest scrolls. */
export function fitTeam(
  layout: Pick<GraphLayout, "width" | "height">,
  frame: { readonly width: number; readonly height: number },
): Viewport {
  const across = Math.min(1, (frame.width - 32) / Math.max(1, layout.width));
  // 72 leaves room for the zoom buttons under the last row.
  const down = (frame.height - 72) / Math.max(1, layout.height);
  const scale = Math.min(across, Math.max(0.85, down));
  return { scale, x: Math.max(16, (frame.width - layout.width * scale) / 2), y: 16 };
}

export const FOCUS_SCALE = 1.35;
/** Puts the middle of a card in the middle of the frame. */
export const centerOn = (
  box: Box,
  frame: { readonly width: number; readonly height: number },
  scale: number,
): Viewport => ({
  scale,
  x: frame.width / 2 - (box.x + box.width / 2) * scale,
  y: frame.height / 2 - (box.y + box.height / 2) * scale,
});

/** Zooms while the point under the cursor stays where it is. */
export function zoomAt(view: Viewport, at: Point, factor: number): Viewport {
  const scale = clampScale(view.scale * factor);
  const ratio = scale / view.scale;
  return { scale, x: at.x - (at.x - view.x) * ratio, y: at.y - (at.y - view.y) * ratio };
}

/** Which threads to stream. The server sends each one's items, so this stays bounded. */
export const MAX_STREAMS = 24;
export function streamedKeys(graph: AgentGraph, selected: string | null): string[] {
  const agents = graph.nodes.filter((node) => node.type === "agent");
  const rank = (node: AgentNode) =>
    node.key === selected
      ? 0
      : isActive(node.status)
        ? 1
        : node.kind === "chief"
          ? 2
          : // Their last reply is what the user reads next.
            node.isUnseen && !node.isCrew
            ? 3
            : 4;
  return agents
    .toSorted(
      (a, b) => rank(a) - rank(b) || activityOf(b.thread).localeCompare(activityOf(a.thread)),
    )
    .slice(0, MAX_STREAMS)
    .map((node) => node.key)
    .toSorted();
}
