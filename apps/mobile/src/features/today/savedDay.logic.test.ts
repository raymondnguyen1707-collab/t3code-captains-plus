import { EnvironmentId } from "@t3tools/contracts";
import { describe, expect, it } from "vite-plus/test";

import type { DayFiles } from "./dayFiles";
import {
  dayToShow,
  doneWith,
  NOTHING_SAVED,
  parseSaved,
  type Tick,
  withDay,
  withoutTicks,
  withTick,
} from "./savedDay.logic";

const mac = EnvironmentId.make("mac");
const tick = (id: string, isDone: boolean, day = "2026-12-25"): Tick => ({
  environmentId: mac,
  cwd: "/c",
  day,
  id,
  isDone,
  at: 1,
});
const files: DayFiles = {
  environmentId: mac,
  cwd: "/c",
  assistantThreadId: null,
  routine: [{ id: "f", title: "Làm sâu", kind: "focus", days: [5], start: "09:00", end: "12:00" }],
  plan: {
    note: "",
    priorities: [{ id: "1", title: "Chọn tester", why: "" }],
    learning: null,
    habits: [],
    review: null,
  },
  done: ["1"],
  meetings: [],
  answers: [{ day: "2026-12-24", app: "yt", kind: "distraction", note: "" }],
  phoneDays: [],
  isLoading: false,
  isUnreachable: false,
  files: [],
};
const saved = withDay(NOTHING_SAVED, files, "2026-12-25", 1000);

describe("saved day", () => {
  it("survives being written down, and a broken file counts as nothing", () => {
    const state = withTick(saved, tick("2", true));
    expect(parseSaved(JSON.stringify(state))).toEqual(state);
    expect(parseSaved("{")).toEqual(NOTHING_SAVED);
  });
  it("is written again only when the day changed or the copy is old", () => {
    expect(withDay(saved, files, "2026-12-25", 2000)).toBe(saved);
    expect(withDay(saved, { ...files, done: [] }, "2026-12-25", 2000).day?.done).toEqual([]);
    expect(withDay(saved, files, "2026-12-25", 1000 + 5 * 60_000).day?.savedAt).toBe(301_000);
  });
  it("gives way to the Mac's own files", () => {
    expect(dayToShow(files, saved.day, "2026-12-25")).toBe(files);
    expect(dayToShow(null, null, "2026-12-25")).toBeNull();
    const cut = { ...files, plan: null, routine: [], isUnreachable: true };
    expect(dayToShow(cut, saved.day, "2026-12-25")).toMatchObject({
      plan: files.plan,
      done: ["1"],
      isUnreachable: true,
    });
  });
  it("keeps the weekly routine on another day, but not yesterday's plan", () => {
    expect(dayToShow(null, saved.day, "2026-12-26")).toMatchObject({
      routine: files.routine,
      plan: null,
      done: [],
      meetings: [],
    });
  });
});

describe("ticks waiting for the Mac", () => {
  it("keeps the last word on each task of each day", () => {
    const state = [tick("1", true), tick("1", true, "2026-12-24"), tick("1", false)].reduce(
      withTick,
      NOTHING_SAVED,
    );
    expect(state.ticks.map(({ day, isDone }) => [day, isDone])).toEqual([
      ["2026-12-24", true],
      ["2026-12-25", false],
    ]);
  });
  it("adds them to what the Mac has", () => {
    expect(doneWith(["1", "3"], [tick("1", false), tick("2", true)])).toEqual(["3", "2"]);
    expect(doneWith(["1"], [tick("1", true)])).toEqual(["1"]);
  });
  it("does not drop a tick that changed while the old one was on its way", () => {
    const old = tick("1", true);
    const state = withTick(withTick(NOTHING_SAVED, old), tick("1", false));
    expect(withoutTicks(state, [old]).ticks).toHaveLength(1);
  });
});
