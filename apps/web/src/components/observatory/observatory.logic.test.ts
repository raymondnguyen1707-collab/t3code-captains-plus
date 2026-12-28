import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import type { OrchestrationV2ProjectedTurnItem } from "@t3tools/contracts";
import { ThreadId } from "@t3tools/contracts";
import * as DateTime from "effect/DateTime";
import { describe, expect, it } from "vite-plus/test";

import { captainGroup } from "../captains/captains.logic";
import { botPresence, lookFor, threadLook } from "../captains/threadBot.logic";
import {
  activitiesOf,
  currentTask,
  describeCommand,
  exchangesOf,
  mergeExchanges,
  startersOf,
} from "./activity.logic";
import {
  agentStatus,
  buildGraph,
  centerOn,
  layoutGraph,
  layoutTeam,
  NODE_HEIGHT,
  streamedKeys,
  TONE_LABEL,
  TONES,
} from "./observatory.logic";
import { readModel } from "./modelBrand";
import { agoLabel, currentRow, quickQuestion, tiersOf } from "./monitor.logic";

const NOW = "2026-12-20T12:00:00.000Z";
const thread = (id: string, extra: Record<string, unknown> = {}) =>
  ({
    id,
    environmentId: "mac",
    title: id,
    lineage: { parentThreadId: null, relationshipToParent: null },
    delegatedFrom: null,
    archivedAt: null,
    deletedAt: null,
    settledOverride: null,
    snoozedUntil: null,
    snoozedAt: null,
    pinnedAt: null,
    latestRun: null,
    runtime: null,
    createdAt: NOW,
    updatedAt: NOW,
    ...extra,
  }) as unknown as EnvironmentThreadShell;
const running = { latestRun: { runId: "r", status: "running" }, runtime: { status: "running" } };
const groupOf = (id: string) =>
  captainGroup(ThreadId.make(id), {
    name: id,
    role: "Job",
    look: { name: "bot", color: "blue" },
    section: null,
  });
const captain = (id: string, extra = {}) => thread(id, { group: groupOf(id), ...extra });
const worker = (id: string, of: string, extra = {}) => thread(id, { group: groupOf(of), ...extra });
const subagent = (id: string, parent: string, extra = {}) =>
  thread(id, {
    settledOverride: "settled",
    lineage: { parentThreadId: parent, relationshipToParent: "subagent" },
    ...extra,
  });
const crew = [
  captain("infra"),
  captain("chief", { title: "Nick Fury - Chief" }),
  captain("ugc"),
  worker("video", "ugc", running),
  subagent("cut", "video", running),
  subagent("trim", "cut", running),
  subagent("old", "video", { createdAt: "2026-12-19T00:00:00.000Z" }),
  thread("studio", { group: { id: "g", name: "Studio" } }),
  thread("loose"),
  worker("finished", "ugc", { settledOverride: "settled" }),
];
const lines = (graph: ReturnType<typeof buildGraph>) =>
  graph.edges.map(({ from, to, kind }) => `${from} ${kind} ${to}`.replaceAll("mac:", ""));

describe("buildGraph", () => {
  it("draws chief, captains, workers and nested subagents, and gathers uncaptained threads", () => {
    expect(lines(buildGraph(crew, { now: NOW })).toSorted()).toEqual([
      "chief org infra",
      "chief org ugc",
      "cut delegation trim",
      "group: group loose",
      "group:studio group studio",
      "ugc delegation video",
      "video delegation cut",
    ]);
  });

  it("hangs a thread filed elsewhere under the agent that started it", () => {
    const startedBy = new Map([
      ["mac:studio", "mac:infra"],
      ["mac:infra", "mac:chief"],
      ["mac:loose", "mac:gone"],
    ]);
    const drawn = lines(buildGraph(crew, { now: NOW, startedBy }));
    expect(drawn).toContain("infra delegation studio");
    expect(drawn).toContain("group: group loose");
    expect(drawn).not.toContain("group:studio group studio");
  });

  it("still draws two threads that name each other as their starter", () => {
    const pair = [thread("a"), thread("b")];
    const startedBy = new Map([
      ["mac:a", "mac:b"],
      ["mac:b", "mac:a"],
    ]);
    const graph = buildGraph(pair, { now: NOW, startedBy });
    const folds = new Map([...layoutGraph(graph).folds!.keys()].map((key) => [key, true]));
    expect(layoutGraph(graph, { folds }).places.size).toBe(3);
  });

  it("keeps the line of command above a working agent when only active ones show", () => {
    const graph = buildGraph(crew, {
      now: NOW,
      tones: new Set(["working"] as const),
      keepsLeaders: true,
    });
    expect(graph.nodes.map((node) => node.key.replace("mac:", "")).toSorted()).toEqual([
      "chief",
      "cut",
      "trim",
      "ugc",
      "video",
    ]);
  });

  it("places every card once, without two on top of each other", () => {
    const graph = buildGraph(crew, { now: NOW });
    const shut = layoutGraph(graph);
    const folds = new Map([...shut.folds!.keys()].map((key) => [key, true]));
    const { places } = layoutGraph(graph, { folds });
    expect(places.size).toBe(graph.nodes.length);
    const spots = [...places.values()];
    for (const [index, a] of spots.entries())
      for (const b of spots.slice(index + 1))
        expect(a.x !== b.x || Math.abs(a.y - b.y) > NODE_HEIGHT).toBe(true);
  });

  it("draws one box around the captains of a section and their crews", () => {
    const filed = (id: string, section: string) =>
      thread(id, {
        group: captainGroup(ThreadId.make(id), {
          name: id,
          role: "Job",
          look: { name: "bot", color: "blue" },
          section,
        }),
      });
    const teams = [
      captain("chief"),
      filed("qa", "Creative"),
      filed("keeper", "Ops"),
      filed("intel", "Creative"),
      captain("loose"),
      worker("video", "keeper"),
      thread("studio", { group: { id: "g", name: "Studio" } }),
    ];
    const graph = buildGraph(teams, { now: NOW });
    const shut = layoutGraph(graph);
    // Nobody is at work, so every thread is folded into its card.
    expect(shut.places.has("mac:video")).toBe(false);
    expect(shut.folds!.get("mac:keeper")).toEqual({ count: 1, isOpen: false });
    expect(layoutGraph(graph, { selected: "mac:video" }).places.has("mac:video")).toBe(true);
    const folds = new Map([...shut.folds!.keys()].map((key) => [key, true]));
    const { places, zones, links } = layoutGraph(graph, { folds });
    // A thread sits further in than its captain, on a branch of its own.
    expect(places.get("mac:video")!.x).toBeGreaterThan(places.get("mac:keeper")!.x);
    expect(links!.some((link) => link.endsWith(`H${places.get("mac:video")!.x}`))).toBe(true);
    const inside = (key: string) =>
      zones
        .filter((zone) => {
          const card = places.get(`mac:${key}`)!;
          return (
            card.x >= zone.x &&
            card.y >= zone.y &&
            card.x + card.width <= zone.x + zone.width &&
            card.y + card.height <= zone.y + zone.height
          );
        })
        .map((zone) => zone.name);
    expect(zones.map((zone) => [zone.name, zone.count]).toSorted()).toEqual([
      ["Creative", 2],
      ["Ops", 1],
    ]);
    expect(["qa", "intel", "keeper", "video", "chief", "loose", "studio"].map(inside)).toEqual([
      ["Creative"],
      ["Creative"],
      ["Ops"],
      ["Ops"],
      [],
      [],
      [],
    ]);
    const [first, second] = zones.toSorted((a, b) => a.x - b.x);
    expect(second!.y).toBe(first!.y);
    expect(second!.x).toBeGreaterThan(first!.x + first!.width);
  });

  it("filters by state without the leaders, but never leaves a subagent without its card", () => {
    const busy = [captain("ugc"), worker("video", "ugc"), subagent("cut", "video", running)];
    const graph = buildGraph(busy, { now: NOW, tones: new Set(["working"] as const) });
    expect(graph.nodes.map((node) => node.key).toSorted()).toEqual(["mac:cut", "mac:video"]);
  });

  it.each([300, 700, 1080, 2400])("packs the team without overlap at %i wide", (width) => {
    const extra = Array.from({ length: 23 }, (_, index) =>
      thread(`t${index}`, { group: { id: `g${index % 4}`, name: `Group ${index % 4}` } }),
    );
    const helpers = Array.from({ length: 19 }, (_, index) => subagent(`h${index}`, "t3", running));
    const graph = buildGraph([...crew, ...extra, ...helpers], { now: NOW });
    const { places, zones, width: used } = layoutTeam(graph, width);
    const agents = graph.nodes.filter((node) => node.type === "agent");
    expect(places.size).toBe(agents.length);
    expect(used).toBeLessThanOrEqual(Math.max(width, 232) + 0.01);
    type Rect = { x: number; y: number; width: number; height: number };
    const clash = (a: Rect, b: Rect) =>
      a.x < b.x + b.width - 0.01 &&
      b.x < a.x + a.width - 0.01 &&
      a.y < b.y + b.height &&
      b.y < a.y + a.height;
    const isApart = (all: ReadonlyArray<Rect>) =>
      all.every((a, index) => all.slice(index + 1).every((b) => !clash(a, b)));
    const at = (isSubagent: boolean) =>
      agents
        .filter((node) => (node.kind === "subagent") === isSubagent)
        .map((node) => places.get(node.key)!);
    expect(isApart(zones)).toBe(true);
    expect(isApart(at(false))).toBe(true);
    expect(isApart(at(true))).toBe(true);
    const inside = (a: Rect, b: Rect) =>
      a.x >= b.x &&
      a.y >= b.y &&
      a.x + a.width <= b.x + b.width &&
      a.y + a.height <= b.y + b.height;
    expect(at(true).every((chip) => at(false).some((card) => inside(chip, card)))).toBe(true);
    expect(at(false).every((card) => zones.some((zone) => inside(card, zone)))).toBe(true);
  });

  it("gives workers and nested subagents their captain’s look", () => {
    expect(lookFor("abc")).toEqual(lookFor("abc"));
    const looks = Array.from({ length: 40 }, (_, index) => JSON.stringify(lookFor(`id-${index}`)));
    expect(new Set(looks).size).toBeGreaterThan(30);
    const { nodes } = buildGraph(crew, { now: NOW });
    const look = (id: string) => nodes.find((node) => node.key === `mac:${id}` && "look" in node);
    expect(look("trim")).toMatchObject({ look: { name: "bot", color: "blue" } });
    for (const node of nodes)
      if (node.type === "agent" && node.kind !== "subagent")
        expect(threadLook(node.thread, undefined)).toEqual(node.look);
  });

  it("keeps manual choices outside captain groups", () => {
    const cat = { name: "cat", color: "pink" } as const;
    const looks = Object.fromEntries(crew.map((thread) => [thread.id, cat]));
    const { nodes } = buildGraph(crew, { now: NOW, looks });
    for (const node of nodes)
      if (node.type === "agent" && node.kind !== "subagent") {
        const inherits = node.kind === "captain" || node.kind === "chief" || node.isCrew;
        expect(node.look.name === "cat").toBe(!inherits);
        expect(threadLook(node.thread, cat)).toEqual(node.look);
      }
  });

  it("has a thread's bot act out its status", () => {
    expect(botPresence("approval", true)).toBe("attention");
    expect(botPresence("working", false)).toBe("working");
    expect(botPresence("failed", true)).toBe("unread");
    expect(botPresence("waiting", false)).toBe("idle");
  });

  it("centers a card in the frame", () => {
    const frame = { width: 1000, height: 600 };
    const view = centerOn({ x: 100, y: 50, width: 200, height: 80 }, frame, 1.5);
    expect(view.x + 200 * view.scale).toBe(500);
    expect(view.y + 90 * view.scale).toBe(300);
  });

  it("streams a bounded number of threads, with the selected and working ones first", () => {
    const many = [...crew, ...Array.from({ length: 60 }, (_, index) => thread(`t${index}`))];
    const keys = streamedKeys(buildGraph(many, { now: NOW }), "mac:t59");
    expect(keys).toHaveLength(24);
    expect(keys).toEqual(expect.arrayContaining(["mac:t59", "mac:video", "mac:cut", "mac:chief"]));
  });

  it("streams the finished threads the user has not read before the read ones", () => {
    const at = (minute: string) => `2026-12-20T0${minute}:00.000Z`;
    const many = Array.from({ length: 60 }, (_, index) =>
      thread(`t${index}`, {
        latestRun: { status: "completed", completedAt: at("8:00") },
        updatedAt: at(index === 7 ? "7:00" : "8:00"),
      }),
    );
    const lastVisited = ({ id }: { id: string }) => (id === "t7" ? undefined : NOW);
    const keys = streamedKeys(buildGraph(many, { now: NOW, lastVisited }), null);
    expect(keys).toContain("mac:t7");
  });

  it.each([
    [{ hasPendingApprovals: true, ...running }, "attention", "Chờ duyệt"],
    [{ latestRun: { status: "failed" }, runtime: { status: "failed" } }, "failed", "Lỗi"],
    [{ runtime: { status: "failed", lastErrorClass: "usage_limit" } }, "failed", "Hết hạn mức"],
    [{ runtime: { status: "running" }, blockedOnThreadWait: true }, "waiting", "Chờ kết quả"],
    [running, "working", "Đang làm"],
    [{ latestRun: { status: "completed" } }, "done", "Xong lượt"],
    [{ latestRun: { status: "interrupted" } }, "idle", "Đã dừng"],
    [{}, "idle", "Sẵn sàng"],
  ])("gives %j one state", (extra, tone, label) => {
    expect(agentStatus(thread("a", extra))).toEqual({ tone, label });
  });

  it("names every state once", () => {
    expect(new Set(TONES.map((tone) => TONE_LABEL[tone])).size).toBe(TONES.length);
  });
});

describe("readModel", () => {
  it.each([
    ["cc/claude-opus-5-6", "claude", "Opus 5.6"],
    ["claude-haiku-5-5", "claude", "Haiku 5.5"],
    ["cx/gpt-6.2-astra", "openai", "GPT-6.2-Astra"],
    ["pati9r/ag/gemini-4-neon", "gemini", "Gemini 4 Neon"],
    ["pati9r/xai/grok-4.7", "grok", "Grok 4.7"],
    ["pati9r/kimi/k3.2-flash", "kimi", "Kimi K3.2 Flash"],
    ["somewhere/new-thing", null, "new-thing"],
  ])("reads %s", (slug, brand, name) => expect(readModel(slug)).toEqual({ brand, name }));
});

let ordinal = 0;
const item = (type: string, extra: Record<string, unknown> = {}, minute = 0) => {
  const at = DateTime.makeUnsafe(Date.parse(NOW) + minute * 60_000);
  return {
    position: ordinal,
    visibility: "local",
    item: {
      id: `i${ordinal++}`,
      type,
      status: "completed",
      startedAt: at,
      completedAt: at,
      updatedAt: at,
      ...extra,
    },
  } as unknown as OrchestrationV2ProjectedTurnItem;
};
const names = (id: string) => (id === "ugc" ? "ugc-director" : null);
const keyOf = (id: string) => `mac:${id}`;

describe("activity in Vietnamese", () => {
  it.each([
    [`/bin/zsh -lc "cd ~/app && git status -sb"`, "Kiểm tra git"],
    ["cd /repo && node_modules/.bin/vp test run a.test.ts", "Chạy kiểm thử"],
    ["vp run check src", "Kiểm tra lỗi code"],
    ["pnpm build", "Build ứng dụng"],
    ["git -C /repo push origin main", "Đẩy code lên remote"],
    ["FOO=1 python3 /a/b/contra.py --x", "Chạy script contra.py"],
    ["export A=1; rg -n foo src | head", "Tìm trong file"],
    ["cat a.txt; grep x b; pnpm test", "Chạy kiểm thử"],
    ["cat > note.md <<'EOF'\nhello\nEOF", "Ghi file"],
    ["mytool --flag", "Chạy lệnh mytool"],
    ["", "Chạy lệnh"],
  ])("reads %s", (command, words) => expect(describeCommand(command)).toBe(words));

  it("folds repeats, drops finished thinking and marks failures", () => {
    const read = () => item("dynamic_tool", { toolName: "Read", input: {} });
    const lines = activitiesOf(
      "mac:a",
      [
        read(),
        item("reasoning", { text: "x" }),
        read(),
        item("command_execution", { input: "pnpm test", exitCode: 1 }),
        item("reasoning", { status: "running", text: "x" }),
      ],
      names,
    );
    expect(lines.map(({ text, state, count }) => [text, state, count])).toEqual([
      ["Đọc file", "done", 2],
      ["Chạy kiểm thử", "failed", 1],
      ["Đang suy nghĩ", "running", 1],
    ]);
  });

  it("reads the file out of an ACP tool title", () => {
    const [line] = activitiesOf(
      "mac:a",
      [item("dynamic_tool", { toolName: "Read /repo/src/routes.ts", input: {} })],
      names,
    );
    expect(line!.text).toBe("Đọc file routes.ts");
  });

  it("quotes a reply without the rule under a table's head", () => {
    const text = "Xong\n\n| Bước | Kết quả |\n| --- | :---: |\n| Test | 12 qua |";
    const [line] = activitiesOf("mac:a", [item("assistant_message", { text })], names);
    expect([line!.kind, line!.detail]).toEqual(["reply", "Xong Bước Kết quả Test 12 qua"]);
  });

  it("names the agent on the other end of a message", () => {
    const [sent, got] = activitiesOf(
      "mac:chief",
      [
        item("dynamic_tool", {
          toolName: "mcp__t3-code__t3_thread_send",
          input: { threadId: "ugc", message: "Làm **V31** nhé" },
        }),
        item("user_message", { senderThreadId: "ugc", createdBy: "agent", text: "Xong" }),
      ],
      names,
    );
    expect([sent!.text, sent!.detail]).toEqual(["Nhắn cho ugc-director", "Làm V31 nhé"]);
    expect(got!.text).toBe("Nhận tin từ ugc-director");
  });
});

describe("exchanges", () => {
  it("counts a message once although both threads record it", () => {
    const send = (minute: number, message: string) =>
      item(
        "dynamic_tool",
        { toolName: "t3_thread_send", input: { threadId: "ugc", message } },
        minute,
      );
    const receive = (minute: number, text: string) =>
      item("user_message", { senderThreadId: "chief", createdBy: "agent", text }, minute);
    const merged = mergeExchanges([
      ...exchangesOf("mac:chief", [send(0, "một"), send(5, "hai")], keyOf),
      ...exchangesOf("mac:ugc", [receive(1, "một"), receive(5, "hai")], keyOf),
    ]);
    expect(merged.map(({ from, to, text }) => [from, to, text])).toEqual([
      ["mac:chief", "mac:ugc", "hai"],
      ["mac:chief", "mac:ugc", "một"],
    ]);
  });

  it("takes only a thread's opening message for the task that started it", () => {
    const from = { senderThreadId: "chief", createdBy: "agent" };
    const found = exchangesOf(
      "mac:ugc",
      [
        item("user_message", { ...from, ordinal: 1_000_001, text: "Dựng V31" }),
        item("user_message", { ...from, ordinal: 1_000_009, text: "Thêm nhạc" }, 9),
      ],
      keyOf,
    );
    expect(found.map((one) => one.kind)).toEqual(["delegate", "message"]);
    expect(startersOf(mergeExchanges(found))).toEqual(new Map([["mac:ugc", "mac:chief"]]));
  });

  it("finds the thread a tool started in the tool's wrapped answer", () => {
    const output = { content: JSON.stringify({ taskId: "t", childThreadId: "thread:x%3A1" }) };
    const found = exchangesOf(
      "mac:chief",
      [
        item("dynamic_tool", {
          toolName: "mcp__t3-code__delegate_task",
          input: { title: "QA" },
          output,
        }),
      ],
      keyOf,
    );
    expect(found).toMatchObject([{ kind: "delegate", to: "mac:thread:x%3A1", text: "QA" }]);
  });
});

it("shows the plan's running step as the current task, else the last request", () => {
  const asked = item("user_message", { createdBy: "user", text: "Dựng video" });
  const plan = item("todo_list", {
    steps: [
      { id: "1", text: "Viết", status: "completed" },
      { id: "2", text: "Quay", status: "running" },
    ],
  });
  expect(currentTask([asked, plan])).toEqual({ text: "Quay", source: "plan", done: 1, total: 2 });
  expect(currentTask([plan, asked])).toMatchObject({ text: "Dựng video", total: 0 });
});

describe("tiersOf", () => {
  const seenAt = "2026-12-20T11:00:00.000Z";
  const finished = (at: string) => ({ latestRun: { status: "completed", completedAt: at } });
  const tiers = (threads: ReadonlyArray<EnvironmentThreadShell>) => {
    const { nodes } = buildGraph(threads, { now: NOW, lastVisited: () => seenAt });
    const found = tiersOf(nodes.flatMap((node) => (node.type === "agent" ? [node] : [])));
    const names = (list: ReadonlyArray<{ readonly name: string }>) => list.map((node) => node.name);
    return {
      need: names(found.need),
      fresh: names(found.fresh),
      working: names(found.working),
      rest: found.rest.map(({ team, agents }) => [team, names(agents)]),
    };
  };
  const after = "2026-12-20T11:30:00.000Z";
  const before = "2026-12-20T10:00:00.000Z";

  it("puts every agent in one tier, questions ahead of errors", () => {
    expect(
      tiers([
        thread("broken", {
          latestRun: { status: "failed", completedAt: after },
          runtime: { status: "failed" },
        }),
        thread("asks", { hasPendingUserInput: true, pendingUserInputAt: before }),
        thread("new", finished(after)),
        thread("newer", finished("2026-12-20T11:45:00.000Z")),
        thread("read", finished(before)),
        thread("busy", running),
      ]),
    ).toEqual({
      need: ["asks", "broken"],
      fresh: ["newer", "new"],
      working: ["busy"],
      rest: [["Không thuộc nhóm", ["read"]]],
    });
  });

  it("leaves a crew's results to its captain, but not its questions", () => {
    const found = tiers([
      captain("ugc", finished(after)),
      worker("w1", "ugc", finished(after)),
      worker("w2", "ugc", { hasPendingApprovals: true }),
    ]);
    expect(found.fresh).toEqual(["ugc"]);
    expect(found.need).toEqual(["w2"]);
    expect(found.rest.flatMap(([, names]) => names)).toEqual(["w1"]);
  });

  it("gives subagents no row", () => {
    const found = tiers([thread("lead", running), subagent("sub", "lead", running)]);
    expect(found.working).toEqual(["lead"]);
  });
});

it("keeps the place in the list when the current row leaves it", () => {
  expect(currentRow(["a", "b"], null)).toBe("a");
  expect(currentRow(["x", "b"], { key: "b", index: 0 })).toBe("b");
  expect(currentRow(["a", "c"], { key: "b", index: 1 })).toBe("c");
  expect(currentRow(["a"], { key: "b", index: 1 })).toBe("a");
  expect(currentRow([], { key: "b", index: 0 })).toBeNull();
});

it.each([
  ["2026-12-20T11:59:30.000Z", "vừa mới"],
  ["2026-12-20T12:00:30.000Z", "vừa mới"],
  ["2026-12-20T11:48:00.000Z", "12 phút"],
  ["2026-12-20T07:00:00.000Z", "5 giờ"],
  ["2026-12-17T12:00:00.000Z", "3 ngày"],
])("reads %s as %s", (since, label) => expect(agoLabel(since, Date.parse(NOW))).toBe(label));

describe("quickQuestion", () => {
  const question = { id: "q", header: "Hook", question: "A?", options: [], multiSelect: false };
  const ask = (extra: Record<string, unknown> = {}) =>
    ({ requestId: "r", questions: [question], responseCapability: "live", ...extra }) as never;
  it("takes one single-choice question only", () => {
    expect(quickQuestion([ask()])).toMatchObject({ question: { id: "q" } });
    expect(quickQuestion([])).toBeNull();
    expect(quickQuestion([ask(), ask()])).toBeNull();
    expect(quickQuestion([ask({ questions: [question, question] })])).toBeNull();
    expect(quickQuestion([ask({ questions: [{ ...question, multiSelect: true }] })])).toBeNull();
    expect(quickQuestion([ask({ responseCapability: "not_resumable" })])).toBeNull();
  });
});
