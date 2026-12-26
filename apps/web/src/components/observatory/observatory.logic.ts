import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import {
  hasUnseenCompletion,
  resolveThreadListRowStatus,
} from "@t3tools/client-runtime/state/thread-status";
import { effectiveSnoozed } from "@t3tools/client-runtime/state/thread-settled";
import { isListedThreadLineage, type ThreadId } from "@t3tools/contracts";

import {
  activityOf,
  type CaptainLook,
  parseCaptainGroupName,
  partitionSidebar,
  sectionNameOf,
  threadKeyOf,
} from "../captains/captains.logic";
import { type ChosenLooks, lookFor } from "../captains/threadBot.logic";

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

const isChief = (title: string) => /^chief\b/iu.test(title.trim());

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
      look: more.look ?? options.looks?.[thread.id] ?? lookFor(thread.id),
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
        to: add(worker, "worker", { isCrew: true }),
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
  addGroup("", "Không thuộc nhóm", loose);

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
  if (kind !== "chief" && kind !== "captain") return groupLabelOf(thread) ?? "Không thuộc nhóm";
  return (thread.group && parseCaptainGroupName(thread.group.name).section) ?? "Captain";
}

export const NODE_WIDTH = 220;
export const NODE_HEIGHT = 74;
const COLUMN_GAP = 60;
const ROW_GAP = 12;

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
export interface GraphLayout {
  readonly places: ReadonlyMap<string, Box>;
  /** The areas behind the cards. Only the team layout has them. */
  readonly zones: ReadonlyArray<Zone>;
  readonly width: number;
  readonly height: number;
}

/**
 * Columns left to right, parents beside the middle of their children. Each column packs on its
 * own, so captains without a crew do not push the crews of others apart.
 */
const ZONE_GAP = 14;
const ZONE_PAD = 12;
const ZONE_HEAD = 34;

export function layoutGraph(graph: AgentGraph): GraphLayout {
  const children = new Map<string, string[]>();
  const hasParent = new Set<string>();
  for (const edge of graph.edges) {
    children.set(edge.from, [...(children.get(edge.from) ?? []), edge.to]);
    hasParent.add(edge.to);
  }
  const kindOf = new Map(
    graph.nodes.map((node) => [node.key, node.type === "group" ? "group" : node.kind]),
  );
  const columnOf = (key: string) => {
    const kind = kindOf.get(key);
    // A group is no captain. Beside the crews, its lines also do not cross the captains' column.
    return kind === "chief" ? 0 : kind === "captain" ? 1 : 2;
  };
  const next = new Map<number, number>();
  const places = new Map<string, Box>();
  const size = { width: NODE_WIDTH, height: NODE_HEIGHT };
  const sectionOf = new Map<string, string>();
  for (const node of graph.nodes) {
    if (node.type !== "agent" || (node.kind !== "chief" && node.kind !== "captain")) continue;
    const name = teamNameOf(node);
    if (name !== "Captain") sectionOf.set(node.key, name);
  }
  /** The captains of a sidebar section and their crews, to draw one box around. */
  const sections = new Map<string, { keys: string[]; count: number }>();
  let open: string | undefined;
  let held: string[] | undefined;
  /** Nothing after this goes beside the box above. */
  const closeSection = () => {
    if (open === undefined) return;
    const floor = Math.max(...next.values()) + ZONE_GAP;
    for (const column of [0, 1, 2]) next.set(column, floor);
    open = undefined;
  };
  const place = (key: string, column: number) => {
    const section = sectionOf.get(key);
    if (section !== undefined && section !== open) {
      closeSection();
      const floor = Math.max(0, ...next.values()) + ZONE_HEAD;
      for (const each of [0, 1, 2]) next.set(each, floor);
      open = section;
    }
    let zone = section === undefined ? undefined : sections.get(section);
    if (section !== undefined && !zone) sections.set(section, (zone = { keys: [], count: 0 }));
    if (zone) zone.count++;
    const outer = held;
    held = zone?.keys ?? outer;
    held?.push(key);
    // One section after another, captains without one first. Then crews first: a captain without
    // one fits anywhere in its column.
    const below = (children.get(key) ?? []).toSorted(
      (a, b) =>
        (sectionOf.get(a) ?? "").localeCompare(sectionOf.get(b) ?? "") ||
        Number(children.has(b)) - Number(children.has(a)),
    );
    for (const child of below) place(child, Math.max(column + 1, columnOf(child)));
    held = outer;
    const rows = below.map((child) => places.get(child)!.y);
    const middle = rows.length > 0 ? (rows[0]! + rows.at(-1)!) / 2 : 0;
    const y = Math.max(next.get(column) ?? 0, middle);
    next.set(column, y + NODE_HEIGHT + ROW_GAP);
    places.set(key, { x: column * (NODE_WIDTH + COLUMN_GAP), y, ...size });
  };
  for (const node of graph.nodes)
    if (!hasParent.has(node.key)) {
      if (!sectionOf.has(node.key)) closeSection();
      place(node.key, columnOf(node.key));
    }

  // Without a chief there is no first column.
  const boxed = [...sections].map(([name, { keys, count }]): Zone => {
    const cards = keys.map((key) => places.get(key)!);
    const x = Math.min(...cards.map((card) => card.x)) - ZONE_PAD;
    const y = Math.min(...cards.map((card) => card.y)) - ZONE_HEAD;
    return {
      key: `section:${name}`,
      name,
      count,
      x,
      y,
      width: Math.max(...cards.map((card) => card.x + card.width)) + ZONE_PAD - x,
      height: Math.max(...cards.map((card) => card.y + card.height)) + ZONE_PAD - y,
    };
  });
  const left = Math.min(...[...places.values(), ...boxed].map((box) => box.x));
  const shift = places.size > 0 ? left : 0;
  if (shift !== 0)
    for (const [key, point] of places) places.set(key, { ...point, x: point.x - shift });
  const zones = boxed.map((zone) => ({ ...zone, x: zone.x - shift }));
  const boxes = [...places.values(), ...zones];
  return {
    places,
    zones,
    width: Math.max(0, ...boxes.map((box) => box.x + box.width)),
    height: Math.max(0, ...boxes.map((box) => box.y + box.height)),
  };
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
