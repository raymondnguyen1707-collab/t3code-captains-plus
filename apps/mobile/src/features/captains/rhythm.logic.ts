import {
  type AppKind,
  type Change,
  type HabitAnswer,
  kindOf,
  type PhoneDay,
} from "@t3tools/shared/phoneHabits";

export interface HourUse {
  readonly at: number;
  readonly minutes: number;
  /** Minutes in apps he called a distraction. */
  readonly distracted: number;
}
/** The phone's use in each clock hour of a day. */
export function hoursOf(
  day: PhoneDay | undefined,
  answers: ReadonlyArray<HabitAnswer>,
): ReadonlyArray<HourUse> {
  const distractions = (day?.apps ?? []).filter(
    ({ id }) => kindOf(id, answers) === ("distraction" satisfies AppKind),
  );
  return Array.from({ length: 24 }, (_, hour) => ({
    at: hour,
    minutes: Math.round((day?.hours[hour] ?? 0) / 60),
    distracted: Math.round(distractions.reduce((sum, app) => sum + (app.hours[hour] ?? 0), 0) / 60),
  }));
}

/** The hour under a finger on a 24-hour ring, with midnight on top. */
export function hourUnder(dx: number, dy: number): number {
  const turn = Math.atan2(dx, -dy) / (2 * Math.PI);
  return Math.floor(((turn + 1) % 1) * 24);
}

/** Where now and usual sit on one line, 0 to 1, with the larger one near the end. */
export function placesOf(change: Change): { readonly now: number; readonly usual: number } {
  if (change.kind === "late") {
    // From eight in the evening to four at night.
    const at = (minutes: number) => Math.min(1, Math.max(0, (minutes - 20 * 60) / (8 * 60)));
    return { now: at(change.minutesNow), usual: at(change.minutesUsual) };
  }
  const most = Math.max(change.secondsNow, change.secondsUsual, 1) / 0.86;
  return { now: change.secondsNow / most, usual: change.secondsUsual / most };
}
export const isWorse = (change: Change): boolean =>
  change.kind === "late"
    ? change.minutesNow > change.minutesUsual
    : change.secondsNow > change.secondsUsual;
