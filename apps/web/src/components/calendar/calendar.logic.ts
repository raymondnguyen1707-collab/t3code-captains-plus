/* oxlint-disable t3code/no-untranslated-copy -- This page belongs to a personal fork and is Vietnamese by design. */
import { reportedScheduledRunStatus, type ScheduledTaskSchedule } from "@t3tools/contracts";
import type { Entry } from "@t3tools/shared/dayPlan";

import { dayStart, isLive, type Routine, weekdayIn } from "../captains/routines";

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;

/** The server keeps only the latest run, so earlier ones cannot be shown. */
export type RunState = "planned" | "late" | "running" | "done" | "failed";

export interface CalendarRun {
  readonly routine: Routine;
  readonly at: number;
  readonly state: RunState;
}

export const routineKey = ({ environmentId, task }: Routine) => `${environmentId}:${task.id}`;

/** Repeats so often that its runs would bury the others. It is listed above the hours instead. */
export const isFrequent = (schedule: ScheduledTaskSchedule) =>
  schedule.type === "interval" && schedule.everyMs < 2 * HOUR_MS;

/** The latest run and every planned one from `from` until `until`, soonest first. */
export function runsBetween(
  routines: ReadonlyArray<Routine>,
  from: number,
  until: number,
  now: number,
): CalendarRun[] {
  const runs: CalendarRun[] = [];
  for (const routine of routines) {
    const { task, timeZone } = routine;
    const { schedule } = task;
    if (isFrequent(schedule)) continue;
    const add = (at: number, state: RunState) => {
      if (at >= from && at < until) runs.push({ routine, at, state });
    };
    if (task.lastRunAt !== null) {
      const status = reportedScheduledRunStatus(task);
      add(
        Date.parse(task.lastRunAt),
        status === "failed" ? "failed" : status === "succeeded" ? "done" : "running",
      );
    }
    if (!isLive(task) || task.nextRunAt === null) continue;
    const first = Date.parse(task.nextRunAt);
    const step =
      schedule.type === "fixed_time"
        ? DAY_MS
        : schedule.type === "interval"
          ? schedule.everyMs
          : Number.POSITIVE_INFINITY;
    const weekdays =
      schedule.type === "fixed_time" && schedule.weekdays?.length ? schedule.weekdays : null;
    for (let at = first; at < until; at += step)
      if (at === first || weekdays === null || weekdays.includes(weekdayIn(at, timeZone)))
        add(at, at < now - 60_000 ? "late" : "planned");
  }
  return runs.toSorted((a, b) => a.at - b.at);
}

/** Runs of one task on one day share a line in the month. */
export function groupByTask(runs: ReadonlyArray<CalendarRun>) {
  const groups = new Map<string, { run: CalendarRun; count: number }>();
  for (const run of runs) {
    const key = routineKey(run.routine);
    const group = groups.get(key);
    if (group) group.count++;
    else groups.set(key, { run, count: 1 });
  }
  return [...groups.values()];
}

export interface PlacedRun {
  readonly run: CalendarRun;
  readonly top: number;
  readonly height: number;
}

/**
 * Runs have a start and no length, so close ones go under each other at full width, which keeps
 * their titles readable. Each prints its time, as a crowded one sits a little below its hour.
 */
export function placeRuns(
  runs: ReadonlyArray<CalendarRun>,
  day: number,
  hourHeight: number,
): PlacedRun[] {
  const FULL = 40;
  const SHORT = 20;
  const GAP = 2;
  const topOf = (run: CalendarRun) => ((run.at - day) / HOUR_MS) * hourHeight;
  const place = (heights: ReadonlyArray<number>) => {
    let end = 0;
    return runs.map((run, index): PlacedRun => {
      const top = Math.max(topOf(run), end);
      const height = heights[index]!;
      end = top + height + GAP;
      return { run, top, height };
    });
  };
  // A run that was pushed more than half an hour shortens the ones around it to one line.
  const roomy = place(runs.map(() => FULL));
  const crowded = roomy.map(({ run, top }) => top - topOf(run) > hourHeight / 2);
  return place(
    runs.map((_, index) => {
      // The whole block of touching runs shortens together.
      let start = index;
      while (start > 0 && roomy[start]!.top <= roomy[start - 1]!.top + FULL + GAP) start--;
      let end = index;
      while (end + 1 < runs.length && roomy[end + 1]!.top <= roomy[end]!.top + FULL + GAP) end++;
      return crowded.slice(start, end + 1).some(Boolean) ? SHORT : FULL;
    }),
  );
}

export interface PlacedSpan {
  readonly id: string;
  readonly title: string;
  readonly top: number;
  readonly height: number;
  readonly kind: Entry["kind"];
  readonly link: string | null;
  /** A Lark all-day event. It is a chip, not a bar down the whole day. */
  readonly allDay: boolean;
}

const DAY_MINUTES = 24 * 60;

/** Own blocks and Lark meetings, in the same hour scale as `placeRuns`. */
export function placeSpans(entries: ReadonlyArray<Entry>, hourHeight: number): PlacedSpan[] {
  return entries.flatMap((entry) => {
    const minutes = entry.to - entry.from;
    if (minutes <= 0) return [];
    const allDay = entry.from === 0 && entry.to >= DAY_MINUTES;
    return [
      {
        id: entry.id,
        title: entry.title,
        top: allDay ? 0 : (entry.from / 60) * hourHeight,
        height: allDay ? 0 : Math.max((minutes / 60) * hourHeight - 2, 16),
        kind: entry.kind,
        link: entry.link,
        allDay,
      },
    ];
  });
}

export function dayKey(at: number): string {
  const date = new Date(at);
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export type CalendarLayout = "day" | "week" | "month";

/** The days a layout shows around `anchor`. Weeks start on Sunday, as in Lark. */
export function shownDays(layout: CalendarLayout, anchor: number): number[] {
  const date = new Date(anchor);
  if (layout === "day") return [dayStart(anchor)];
  if (layout === "week")
    return Array.from({ length: 7 }, (_, index) => dayStart(anchor, index - date.getDay()));
  const first = new Date(date.getFullYear(), date.getMonth(), 1);
  const lead = first.getDay();
  const length = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
  return Array.from({ length: Math.ceil((lead + length) / 7) * 7 }, (_, index) =>
    dayStart(first.getTime(), index - lead),
  );
}

export function step(layout: CalendarLayout, anchor: number, by: -1 | 1): number {
  if (layout !== "month") return dayStart(anchor, layout === "week" ? by * 7 : by);
  const date = new Date(anchor);
  return new Date(date.getFullYear(), date.getMonth() + by, 1).getTime();
}

const WEEKDAYS = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];

export function scheduleText({ task, timeZone }: Routine): string {
  const { schedule } = task;
  switch (schedule.type) {
    case "webhook":
      return "Khi có webhook";
    case "once":
      return "Một lần";
    case "interval": {
      const minutes = Math.round(schedule.everyMs / 60_000);
      return minutes % 1440 === 0
        ? `Mỗi ${minutes / 1440} ngày`
        : minutes % 60 === 0
          ? `Mỗi ${minutes / 60} giờ`
          : `Mỗi ${minutes} phút`;
    }
    case "fixed_time": {
      const days = [...new Set(schedule.weekdays ?? [])].toSorted((a, b) => a - b);
      const which =
        days.length === 0 || days.length === 7
          ? "Mỗi ngày"
          : days.join() === "1,2,3,4,5"
            ? "T2–T6"
            : days.map((day) => WEEKDAYS[day]).join(", ");
      const here = new Intl.DateTimeFormat().resolvedOptions().timeZone;
      const zone = timeZone && timeZone !== here ? ` (${timeZone})` : "";
      return `${which} ${schedule.timeOfDay}${zone}`;
    }
  }
}

const pad = (value: number) => String(value).padStart(2, "0");
export const clock = (at: number) => {
  const date = new Date(at);
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
};
export const weekdayText = (at: number) => WEEKDAYS[new Date(at).getDay()]!;

/** "Hôm nay 16:45", "Mai 09:00", "CN 27/12 21:00". */
export function whenText(at: number, now: number): string {
  const day = dayStart(at);
  const date = new Date(at);
  const name =
    day === dayStart(now)
      ? "Hôm nay"
      : day === dayStart(now, 1)
        ? "Mai"
        : day === dayStart(now, -1)
          ? "Hôm qua"
          : `${weekdayText(at)} ${date.getDate()}/${date.getMonth() + 1}`;
  return `${name} ${clock(at)}`;
}

export function untilText(at: number, now: number): string {
  const minutes = Math.round((at - now) / 60_000);
  if (minutes < 1) return "sắp chạy";
  if (minutes < 60) return `còn ${minutes} phút`;
  const hours = Math.floor(minutes / 60);
  if (hours >= 24) return `còn ${Math.floor(hours / 24)} ngày`;
  return minutes % 60 === 0 ? `còn ${hours} giờ` : `còn ${hours} giờ ${minutes % 60} phút`;
}

export function rangeText(layout: CalendarLayout, anchor: number): string {
  const days = shownDays(layout, anchor);
  const short = (at: number) => `${new Date(at).getDate()}/${new Date(at).getMonth() + 1}`;
  const year = new Date(anchor).getFullYear();
  if (layout === "month") return `Tháng ${new Date(anchor).getMonth() + 1}, ${year}`;
  if (layout === "day") return `${weekdayText(anchor)} ${short(anchor)}/${year}`;
  return `${short(days[0]!)} – ${short(days[6]!)}/${new Date(days[6]!).getFullYear()}`;
}

/** Tasks as they are listed beside the calendar. */
export function groupRoutines(routines: ReadonlyArray<Routine>) {
  const next = ({ task }: Routine) =>
    task.nextRunAt === null ? Number.POSITIVE_INFINITY : Date.parse(task.nextRunAt);
  const byTitle = (a: Routine, b: Routine) => a.task.title.localeCompare(b.task.title);
  const live = routines.filter(({ task }) => isLive(task));
  return {
    timed: live
      .filter(({ task }) => task.schedule.type !== "webhook")
      .toSorted((a, b) => next(a) - next(b) || byTitle(a, b)),
    events: live.filter(({ task }) => task.schedule.type === "webhook").toSorted(byTitle),
    paused: routines.filter(({ task }) => !isLive(task)).toSorted(byTitle),
  };
}
