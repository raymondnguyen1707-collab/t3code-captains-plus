import { describe, expect, it } from "vite-plus/test";

import { phoneBrainOf } from "./brainLayout.ts";
import { drawnLinks, parsePhoneBrain } from "./phoneBrain.ts";
import { captainGroupId, lookFor, rowsOf, threadLook } from "./threadBots.ts";
import { ThreadId } from "@t3tools/contracts";

const notes = Array.from(
  { length: 40 },
  (_, i) =>
    [`0${(i % 5) + 1}_X/Topic ${i % 7}/Note ${i}.md`, `Note ${i}`, 1_797_000_000, 10] as const,
);
const links = notes.flatMap((_, i) => (i === 0 ? [] : [i, Math.floor(i / 2)]));
const brain = phoneBrainOf({ version: "a", nodes: notes, links }, "/root");

describe("phone brain", () => {
  it("survives the trip through the file", () => {
    expect(parsePhoneBrain(JSON.stringify(brain))).toEqual(brain);
    expect(brain.positions).toHaveLength(120);
    expect(Math.max(...brain.positions.map(Math.abs))).toBe(1000);
  });
  it("refuses a file that is cut off or points at notes it lacks", () => {
    expect(parsePhoneBrain(JSON.stringify(brain).slice(0, -20))).toBeNull();
    expect(parsePhoneBrain("null")).toBeNull();
    expect(parsePhoneBrain(JSON.stringify({ ...brain, links: [0, 40] }))).toBeNull();
    expect(parsePhoneBrain(JSON.stringify({ ...brain, positions: [1, 2, 3] }))).toBeNull();
  });
  it("draws a stable part of the links", () => {
    const drawn = drawnLinks(brain);
    expect(drawn.length % 2).toBe(0);
    expect(drawn.length).toBeLessThan(links.length);
    expect(drawnLinks(brain)).toEqual(drawn);
  });
});

describe("thread bots", () => {
  const id = ThreadId.make("628b716e-723d-42fc-877e-0df8bdd7d138");
  it("keeps one look per thread, and a captain's own", () => {
    expect(lookFor(id)).toEqual(lookFor(id));
    expect(threadLook({ id })).toEqual(lookFor(id));
    const icon = { kind: "lucide", name: "cat", color: "orange" } as const;
    expect(threadLook({ id, group: { id: captainGroupId(id), icon } })).toEqual({
      name: "cat",
      color: "orange",
    });
    expect(threadLook({ id, group: { id: "other", icon } })).toEqual(lookFor(id));
  });
  it("follows the current captain over a saved look until the bot leaves the crew", () => {
    const saved = { name: "target", color: "purple" } as const;
    const first = {
      id: captainGroupId(ThreadId.make("first")),
      icon: { kind: "lucide", name: "triangle", color: "red" },
    } as const;
    const next = {
      id: captainGroupId(ThreadId.make("next")),
      icon: { kind: "lucide", name: "brain", color: "indigo" },
    } as const;
    expect(threadLook({ id, group: first }, saved)).toEqual({ name: "triangle", color: "red" });
    expect(threadLook({ id, group: next }, saved)).toEqual({ name: "brain", color: "indigo" });
    expect(threadLook({ id, group: null }, saved)).toEqual(saved);
  });
  it("has pixels for an icon without its own sprite", () => {
    expect(rowsOf({ name: "no-such-icon", color: "blue" }).length).toBeGreaterThan(6);
  });
});
