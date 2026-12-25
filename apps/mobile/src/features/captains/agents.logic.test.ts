import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import { describe, expect, it } from "vite-plus/test";

import { agentsOf, agoText, choiceOf, headlineOf, slideTextOf, stageOf } from "./agents.logic";

const NOW = "2026-12-25T03:00:00.000Z";
const thread = (id: string, extra: Record<string, unknown> = {}) =>
  ({
    id,
    environmentId: "mac",
    title: id,
    lineage: { parentThreadId: null, relationshipToParent: null },
    archivedAt: null,
    deletedAt: null,
    settledOverride: null,
    snoozedUntil: null,
    snoozedAt: null,
    latestRun: null,
    runtime: null,
    updatedAt: NOW,
    ...extra,
  }) as unknown as EnvironmentThreadShell;
const working = { latestRun: { runId: "r", status: "running" }, runtime: { status: "running" } };
const waiting = { hasPendingApprovals: true };

describe("agents", () => {
  it("leaves out what is settled, archived, asleep or a helper of another thread", () => {
    const agents = agentsOf(
      [
        thread("open"),
        thread("settled", { settledOverride: "settled" }),
        thread("archived", { archivedAt: NOW }),
        thread("asleep", { snoozedUntil: "2026-12-26T00:00:00.000Z", snoozedAt: NOW }),
        thread("child", { lineage: { relationshipToParent: "subagent" } }),
      ],
      NOW,
    );
    expect(
      Object.values(agents)
        .flat()
        .map(({ id }) => id),
    ).toEqual(["open"]);
  });
  it("puts who waits in the middle, the busy near and at most ten on the stage", () => {
    const agents = agentsOf(
      [
        ...Array.from({ length: 14 }, (_, i) => thread(`rest${i}`)),
        thread("busy", working),
        thread("ask", waiting),
      ],
      NOW,
    );
    const stage = stageOf(agents);
    expect(stage[0]).toMatchObject({ ring: 0, state: "waiting", thread: { id: "ask" } });
    expect(stage[1]).toMatchObject({ ring: 1, state: "working", thread: { id: "busy" } });
    expect(stage.slice(2).every(({ ring }) => ring === 2)).toBe(true);
    expect(stage).toHaveLength(8);
    expect(headlineOf(agents)).toEqual({
      title: "Một agent cần anh.",
      detail: "1 đang làm, 14 đang nghỉ",
    });
    expect(stageOf(agentsOf([], NOW))).toEqual([]);
  });
  it("tells how long ago in words", () => {
    const at = (minutes: number) => new Date(Date.parse(NOW) - minutes * 60_000).toISOString();
    expect([0, 12, 200, 3000].map((minutes) => agoText(at(minutes), new Date(NOW)))).toEqual([
      "vừa xong",
      "12 phút trước",
      "3 giờ trước",
      "2 ngày trước",
    ]);
  });
});

describe("sliding to approve", () => {
  const ask = { detail: "npm test", responseCapability: "live" };
  it("is offered only for a question he can read in full", () => {
    expect(slideTextOf(ask)).toBe("npm test");
    expect(slideTextOf({ ...ask, detail: "x".repeat(181) })).toBeNull();
    expect(slideTextOf({ ...ask, detail: "a\nb\nc\nd\ne\nf" })).toBeNull();
    expect(slideTextOf({ responseCapability: "live" })).toBeNull();
  });
  it("is never offered for a choice, for full access, for push hooks or for a dead request", () => {
    expect(slideTextOf({ ...ask, options: [{}] })).toBeNull();
    expect(slideTextOf({ ...ask, fullAccessOverride: {} })).toBeNull();
    expect(slideTextOf({ ...ask, pushHooks: {} })).toBeNull();
    expect(slideTextOf({ ...ask, responseCapability: "not_resumable" })).toBeNull();
  });
});

describe("choiceOf", () => {
  const option = (label: string, extra = {}) => ({ label, description: label, ...extra });
  const question = {
    id: "q",
    question: "Người kể chuyện nên bao nhiêu tuổi?",
    multiSelect: false,
    options: [option("52 tuổi", { value: "52", description: "Hợp footage" }), option("47 tuổi")],
  };
  const request = { responseCapability: "live", questions: [question] };

  it("offers a short question with a few plain options", () => {
    expect(choiceOf(request)?.options).toEqual([
      { answer: "52", label: "52 tuổi", detail: "Hợp footage" },
      { answer: "47 tuổi", label: "47 tuổi", detail: null },
    ]);
  });

  it("sends him to the chat for anything one tap cannot answer in full", () => {
    const withQuestion = (change: object) =>
      choiceOf({ ...request, questions: [{ ...question, ...change }] });
    expect(choiceOf({ ...request, questions: [question, question] })).toBeNull();
    expect(choiceOf({ ...request, responseCapability: "not_resumable" })).toBeNull();
    expect(withQuestion({ multiSelect: true })).toBeNull();
    expect(withQuestion({ question: "a".repeat(200) })).toBeNull();
    expect(withQuestion({ options: [option("Một")] })).toBeNull();
    expect(withQuestion({ options: [option("Một"), option("Hai", { preview: "x" })] })).toBeNull();
  });
});
