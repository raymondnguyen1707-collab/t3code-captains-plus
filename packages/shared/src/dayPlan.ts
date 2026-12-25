// oxlint-disable effecttsgo/global-date -- Local calendar days and clock times, the same on phone and Mac.
import * as Schema from "effect/Schema";

/** The day as T3 Companion and the assistant keep it on the Mac. Desktop and phone read the same files. */
export const BlockKind = Schema.Literals([
  "plan",
  "learn",
  "focus",
  "work",
  "break",
  "review",
  "personal",
]);
export type BlockKind = typeof BlockKind.Type;
/** Days run from 1, Monday, to 7. Times are local, as HH:MM. */
export const Block = Schema.Struct({
  id: Schema.String,
  title: Schema.String,
  kind: BlockKind,
  days: Schema.Array(Schema.Number),
  start: Schema.String,
  end: Schema.String,
});
export type Block = typeof Block.Type;

const Lesson = Schema.Struct({
  title: Schema.String,
  url: Schema.String,
  kind: Schema.Literals(["video", "blog"]),
  minutes: Schema.Number,
  why: Schema.String,
});
/** What the assistant wrote for a day. */
export const Plan = Schema.Struct({
  note: Schema.String,
  priorities: Schema.Array(
    Schema.Struct({ id: Schema.String, title: Schema.String, why: Schema.String }),
  ),
  learning: Schema.NullOr(Lesson),
  habits: Schema.Array(Schema.Struct({ id: Schema.String, title: Schema.String })),
  review: Schema.NullOr(Schema.String),
});
export type Plan = typeof Plan.Type;

export const Meeting = Schema.Struct({
  id: Schema.String,
  title: Schema.String,
  start: Schema.String,
  end: Schema.String,
  link: Schema.NullOr(Schema.String),
  meeting: Schema.NullOr(Schema.String),
});
export type Meeting = typeof Meeting.Type;

export interface Entry {
  readonly id: string;
  readonly title: string;
  /** Minutes since midnight. */
  readonly from: number;
  readonly to: number;
  readonly kind: Block["kind"] | "meeting";
  readonly link: string | null;
}

export const minutesOf = (clock: string) => {
  const [hours, minutes] = clock.split(":").map(Number);
  return hours! * 60 + minutes!;
};
export const clockText = (minutes: number) =>
  `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
export const weekdayOf = (date: Date) => ((date.getDay() + 6) % 7) + 1;
const DAY_MINUTES = 24 * 60;

/** Minutes of `day` at which an instant falls, clamped to that day. */
function minuteWithin(day: Date, iso: string): number {
  const start = new Date(day.getFullYear(), day.getMonth(), day.getDate());
  // An all-day event has a date only, which must not be read as UTC.
  const at = /^\d{4}-\d{2}-\d{2}$/.test(iso) ? new Date(`${iso}T00:00`) : new Date(iso);
  return Math.min(DAY_MINUTES, Math.max(0, Math.round((at.getTime() - start.getTime()) / 60_000)));
}

/** The user's own blocks and the day's meetings, in order. */
export function entriesOf(
  day: Date,
  routine: ReadonlyArray<Block>,
  events: ReadonlyArray<Meeting>,
): ReadonlyArray<Entry> {
  const entries = [
    ...routine
      .filter((block) => block.days.includes(weekdayOf(day)))
      .map((block): Entry => ({
        id: block.id,
        title: block.title,
        from: minutesOf(block.start),
        to: minutesOf(block.end),
        kind: block.kind,
        link: null,
      })),
    ...events.map((event): Entry => ({
      id: `lark:${event.id}`,
      title: event.title,
      from: minuteWithin(day, event.start),
      to: minuteWithin(day, event.end),
      kind: "meeting",
      link: event.meeting ?? event.link,
    })),
  ].filter((entry) => entry.to > entry.from);
  return entries.sort((left, right) => left.from - right.from || left.to - right.to);
}

/** What is on now, a meeting before the block it falls in, and what comes next. */
export function nowAndNext(entries: ReadonlyArray<Entry>, minute: number) {
  const running = entries.filter((entry) => entry.from <= minute && minute < entry.to);
  const isAllDay = (entry: Entry) => entry.to - entry.from >= DAY_MINUTES;
  return {
    now:
      running.find((entry) => entry.kind === "meeting" && !isAllDay(entry)) ??
      running.find((entry) => entry.kind !== "meeting") ??
      null,
    next: entries.find((entry) => entry.from > minute) ?? null,
  };
}

/** Minutes as "2 giờ 5 phút". */
export function lengthText(minutes: number): string {
  const [hours, rest] = [Math.floor(minutes / 60), Math.round(minutes % 60)];
  if (hours === 0) return `${rest} phút`;
  return rest === 0 ? `${hours} giờ` : `${hours} giờ ${rest} phút`;
}

export type BlockProblem = "title" | "time" | "days";
export function problemOf(block: Block): BlockProblem | null {
  if (block.title.trim() === "") return "title";
  const isClock = (clock: string) => /^\d{2}:\d{2}$/.test(clock);
  if (!isClock(block.start) || !isClock(block.end) || block.start >= block.end) return "time";
  return block.days.length === 0 ? "days" : null;
}

export interface Reminder {
  readonly id: string;
  readonly at: Date;
  readonly title: string;
  readonly body: string;
}
const REMINDED: Partial<Record<BlockKind, string>> = {
  plan: "Mở kế hoạch hôm nay, chọn việc làm trước ạ.",
  focus: "Cất điện thoại, làm một việc thôi ạ.",
  review: "Xem lại hôm nay một phút ạ.",
};
/** Reminders at the start of the blocks that matter, for the coming days. Only today's know his tasks. */
export function remindersOf(
  now: Date,
  routine: ReadonlyArray<Block>,
  undoneToday: ReadonlyArray<string>,
  dayCount = 7,
): ReadonlyArray<Reminder> {
  return Array.from({ length: dayCount }, (_, offset) => offset).flatMap((offset) => {
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset);
    return entriesOf(day, routine, []).flatMap((entry): ReadonlyArray<Reminder> => {
      const body = entry.kind === "meeting" ? undefined : REMINDED[entry.kind];
      const at = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, entry.from);
      if (body === undefined || at <= now) return [];
      const task = offset === 0 && entry.kind === "focus" ? undoneToday[0] : undefined;
      return [
        {
          id: `captains:${offset}:${entry.id}`,
          at,
          title: entry.title,
          body: task === undefined ? body : `Việc đang chờ: ${task}`,
        },
      ];
    });
  });
}
