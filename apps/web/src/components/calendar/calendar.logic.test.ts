import type { ScheduledTask, ScheduledTaskSchedule } from "@t3tools/contracts";
import type { Block, Meeting } from "@t3tools/shared/dayPlan";
import { describe, expect, it } from "vite-plus/test";

import { DEFAULT_ROUTINE, type Routine, routineSchedule } from "../captains/routines";
import { entriesOf } from "../myday/myday.logic";
import {
  clock,
  groupByTask,
  groupRoutines,
  placeRuns,
  placeSpans,
  rangeText,
  runsBetween,
  scheduleText,
  shownDays,
  step,
  untilText,
  whenText,
} from "./calendar.logic";

// Local times, so the tests hold in any zone.
const at = (day: number, hour = 0, minute = 0) => new Date(2026, 11, day, hour, minute).getTime();
const NOW = at(24, 14, 0);

const routine = (
  id: string,
  schedule: ScheduledTaskSchedule,
  more: Partial<Record<"nextRunAt" | "lastRunAt", number>> & {
    readonly enabled?: boolean;
    readonly lastRunStatus?: ScheduledTask["lastRunStatus"];
  } = {},
) =>
  ({
    environmentId: "mac",
    timeZone: undefined,
    task: {
      id,
      title: id,
      enabled: more.enabled ?? true,
      schedule,
      nextRunAt: more.nextRunAt === undefined ? null : new Date(more.nextRunAt).toISOString(),
      lastRunAt: more.lastRunAt === undefined ? null : new Date(more.lastRunAt).toISOString(),
      lastRunStatus: more.lastRunStatus ?? "never",
    },
  }) as unknown as Routine;

const daily = routine(
  "daily",
  { type: "fixed_time", timeOfDay: "16:45" },
  { nextRunAt: at(24, 16, 45), lastRunAt: at(23, 16, 45), lastRunStatus: "succeeded" },
);
const sundays = routine(
  "sundays",
  { type: "fixed_time", timeOfDay: "21:00", weekdays: [0] },
  { nextRunAt: at(27, 21) },
);

describe("calendar", () => {
  it("shows the latest run and every planned one in the range", () => {
    const runs = runsBetween([daily, sundays], at(20), at(35), NOW);
    expect(runs.filter(({ routine: { task } }) => task.id === "daily")).toHaveLength(12);
    expect(runs[0]).toMatchObject({ at: at(23, 16, 45), state: "done" });
    expect(
      runs.filter(({ routine: { task } }) => task.id === "sundays").map((run) => run.at),
    ).toEqual([at(27, 21), at(34, 21)]);
    expect(runsBetween([daily], at(25), at(26), NOW).map((run) => clock(run.at))).toEqual([
      "16:45",
    ]);
  });

  it("plans weekday runs and skips the weekend", () => {
    const weekdays = routine("weekdays", routineSchedule(DEFAULT_ROUTINE), {
      nextRunAt: at(21, 9),
    });
    const runs = runsBetween([weekdays], at(20), at(29), at(21));
    expect(runs.map((run) => new Date(run.at).getDay())).toEqual([1, 2, 3, 4, 5, 1]);
  });

  it("marks failed and overdue runs, and plans nothing for a paused task", () => {
    const failed = routine("failed", { type: "webhook" } as ScheduledTaskSchedule, {
      lastRunAt: at(23, 21),
      lastRunStatus: "failed",
    });
    const late = routine("late", { type: "once", runAt: "" }, { nextRunAt: at(24, 13) });
    const paused = { ...daily, task: { ...daily.task, enabled: false } };
    expect(
      runsBetween([failed, late, paused], at(20), at(27), NOW).map((run) => run.state),
    ).toEqual(["done", "failed", "late"]);
    expect(groupRoutines([paused, failed, late])).toMatchObject({
      timed: [late],
      events: [failed],
      paused: [paused],
    });
  });

  it("draws each run of an interval, but not of one that repeats all the time", () => {
    const every = (hours: number) =>
      routine("every", { type: "interval", everyMs: hours * 3_600_000 }, { nextRunAt: at(24, 15) });
    const runs = runsBetween([every(4)], at(24), at(25), NOW);
    expect(runs.map((run) => clock(run.at))).toEqual(["15:00", "19:00", "23:00"]);
    expect(groupByTask(runs)).toMatchObject([{ count: 3 }]);
    expect(runsBetween([every(0.5)], at(24), at(25), NOW)).toEqual([]);
  });

  it("never overlaps runs", () => {
    const same = (count: number, hour: number) =>
      Array.from({ length: count }, (_, index) => ({
        routine: daily,
        at: at(24, hour, index * 5),
        state: "planned" as const,
      }));
    for (const runs of [same(1, 9), same(2, 9), same(6, 9), [...same(5, 8), ...same(1, 20)]]) {
      const placed = placeRuns(runs, at(24), 48);
      placed.forEach(({ top, height }, index) => {
        expect(top).toBeGreaterThanOrEqual(((runs[index]!.at - at(24)) / 3_600_000) * 48);
        const next = placed[index + 1];
        if (next) expect(next.top).toBeGreaterThanOrEqual(top + height);
      });
    }
    const placed = placeRuns([...same(5, 8), ...same(1, 20)], at(24), 48);
    expect(placed.map(({ height }) => height)).toEqual([20, 20, 20, 20, 20, 40]);
    expect(placed.at(-1)!.top).toBe(20 * 48);
  });

  it("covers whole weeks and moves between ranges", () => {
    expect(shownDays("week", NOW)).toEqual([20, 21, 22, 23, 24, 25, 26].map((day) => at(day)));
    const month = shownDays("month", NOW);
    expect(month).toHaveLength(35);
    expect(new Date(month[0]!).getDay()).toBe(0);
    expect(month).toContain(at(31));
    expect(step("week", NOW, 1)).toBe(at(31));
    expect(step("month", at(31), -1)).toBe(new Date(2026, 10, 1).getTime());
    expect(rangeText("week", at(31))).toBe("27/12 – 2/1/2027");
  });

  it("says when in Vietnamese", () => {
    expect(scheduleText(daily)).toBe("Mỗi ngày 16:45");
    expect(scheduleText(sundays)).toBe("CN 21:00");
    expect(
      scheduleText(
        routine("x", { type: "fixed_time", timeOfDay: "09:00", weekdays: [1, 2, 3, 4, 5] }),
      ),
    ).toBe("T2–T6 09:00");
    expect(whenText(at(24, 16, 45), NOW)).toBe("Hôm nay 16:45");
    expect(whenText(at(27, 21), NOW)).toBe("CN 27/12 21:00");
    expect(untilText(at(24, 16, 45), NOW)).toBe("còn 2 giờ 45 phút");
  });

  it("places a deep-work block and a Lark meeting on the hour grid", () => {
    const day = new Date(2026, 11, 29);
    const routine = [
      {
        id: "focus-am",
        title: "Làm việc sâu",
        kind: "focus",
        days: [2],
        start: "08:30",
        end: "12:00",
      },
    ] as ReadonlyArray<Block>;
    const events = [
      {
        id: "1",
        title: "Kevin",
        start: new Date(2026, 11, 29, 19, 0).toISOString(),
        end: new Date(2026, 11, 29, 19, 30).toISOString(),
        link: null,
        meeting: null,
      },
    ] as ReadonlyArray<Meeting>;
    const placed = placeSpans(entriesOf(day, routine, events), 48);
    expect(placed.find((span) => span.id === "focus-am")).toMatchObject({
      top: 8.5 * 48,
      allDay: false,
    });
    expect(placed.find((span) => span.id === "lark:1")?.top).toBe(19 * 48);
  });
});
