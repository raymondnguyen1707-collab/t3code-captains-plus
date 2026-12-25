import { EnvironmentId } from "@t3tools/contracts";
import { Block, Meeting, Plan } from "@t3tools/shared/dayPlan";
import * as Schema from "effect/Schema";

import type { DayFiles } from "./dayFiles";

/** A task he ticked or unticked, kept until the Mac has it. */
const Tick = Schema.Struct({
  environmentId: EnvironmentId,
  cwd: Schema.String,
  day: Schema.String,
  id: Schema.String,
  isDone: Schema.Boolean,
  at: Schema.Number,
});
export type Tick = typeof Tick.Type;

const HabitAnswer = Schema.Struct({
  day: Schema.String,
  app: Schema.String,
  kind: Schema.Literals(["work", "distraction", "neutral"]),
  note: Schema.String,
});
/** The last day the Mac gave in full. */
const SavedDay = Schema.Struct({
  environmentId: EnvironmentId,
  cwd: Schema.String,
  day: Schema.String,
  savedAt: Schema.Number,
  routine: Schema.Array(Block),
  plan: Schema.NullOr(Plan),
  done: Schema.Array(Schema.String),
  meetings: Schema.Array(Meeting),
  answers: Schema.Array(HabitAnswer),
});
export type SavedDay = typeof SavedDay.Type;

const Saved = Schema.Struct({ day: Schema.NullOr(SavedDay), ticks: Schema.Array(Tick) });
export type Saved = typeof Saved.Type;
export const NOTHING_SAVED: Saved = { day: null, ticks: [] };

const decode = Schema.decodeUnknownOption(Schema.fromJsonString(Saved));
export function parseSaved(text: string): Saved {
  const saved = decode(text);
  return saved._tag === "Some" ? saved.value : NOTHING_SAVED;
}

const isSameTask = (a: Tick, b: Tick) =>
  a.environmentId === b.environmentId && a.day === b.day && a.id === b.id;
/** The last word on a task wins, so ticking and unticking leaves one entry. */
export const withTick = (saved: Saved, tick: Tick): Saved => ({
  ...saved,
  ticks: [...saved.ticks.filter((other) => !isSameTask(other, tick)), tick],
});
/** Drops only what was sent. A tick changed while it was on its way is another object and stays. */
export const withoutTicks = (saved: Saved, sent: ReadonlyArray<Tick>): Saved => ({
  ...saved,
  ticks: saved.ticks.filter((tick) => !sent.includes(tick)),
});
/** A day's list with his ticks on top, so what the Mac ticked meanwhile is kept. */
export const doneWith = (
  done: ReadonlyArray<string>,
  ticks: ReadonlyArray<Tick>,
): ReadonlyArray<string> => [
  ...done.filter((id) => !ticks.some((tick) => tick.id === id)),
  ...ticks.filter(({ isDone }) => isDone).map(({ id }) => id),
];

export const isComplete = (files: DayFiles) => !files.isLoading && !files.isUnreachable;

/** How far the time on the saved copy may lag, so an unchanged day is not written every few seconds. */
const SAVE_AGAIN_MS = 5 * 60_000;
export function withDay(saved: Saved, files: DayFiles, day: string, now: number): Saved {
  const { environmentId, cwd, routine, plan, done, meetings, answers } = files;
  const next = { environmentId, cwd, day, routine, plan, done, meetings, answers };
  if (saved.day !== null && now - saved.day.savedAt < SAVE_AGAIN_MS) {
    const { savedAt: _, ...kept } = saved.day;
    const same = (Object.keys(next) as Array<keyof typeof next>).every(
      (key) => JSON.stringify(next[key]) === JSON.stringify(kept[key]),
    );
    if (same) return saved;
  }
  return { ...saved, day: { ...next, savedAt: now } };
}

/** The Mac's files once they are all here, and until then the saved copy. */
export function dayToShow(
  live: DayFiles | null,
  saved: SavedDay | null,
  day: string,
): DayFiles | null {
  if (saved === null || (live !== null && isComplete(live))) return live;
  // The routine repeats every week. The rest belongs to the day it was written for.
  const isToday = saved.day === day;
  return {
    environmentId: saved.environmentId,
    cwd: saved.cwd,
    assistantThreadId: live?.assistantThreadId ?? null,
    routine: saved.routine,
    plan: isToday ? saved.plan : null,
    done: isToday ? saved.done : [],
    meetings: isToday ? saved.meetings : [],
    answers: saved.answers,
    phoneDays: live?.phoneDays ?? [],
    isLoading: false,
    isUnreachable: live?.isUnreachable ?? false,
    files: live?.files ?? [],
  };
}
