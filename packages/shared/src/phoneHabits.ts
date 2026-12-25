// oxlint-disable effecttsgo/global-date -- Local calendar days and clock times, the same on phone and Mac.
/** One day of phone use, as the phone writes it to `phone/<day>.json` in the assistant's folder. */
export interface PhoneApp {
  readonly id: string;
  readonly name: string;
  readonly seconds: number;
  /** Seconds in each clock hour, keyed "0" to "23". */
  readonly hours: Readonly<Record<string, number>>;
}
export interface PhoneDay {
  readonly day: string;
  readonly updatedAt: string;
  readonly totalSeconds: number;
  readonly hours: Readonly<Record<string, number>>;
  readonly apps: ReadonlyArray<PhoneApp>;
}

export type AppKind = "work" | "distraction" | "neutral";
/** What he said about a change. An app with an answer is not asked about again. */
export interface HabitAnswer {
  readonly day: string;
  readonly app: string;
  readonly kind: AppKind;
  readonly note: string;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const isAmount = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value) && value >= 0;
const isHours = (value: unknown): value is Record<string, number> =>
  isRecord(value) &&
  Object.entries(value).every(
    ([hour, seconds]) => /^(1?\d|2[0-3])$/.test(hour) && isAmount(seconds),
  );
const parsed = (text: string): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
};

/** Null for a file that is missing, half written or of another shape. */
export function parsePhoneDay(text: string): PhoneDay | null {
  const value = parsed(text);
  if (!isRecord(value) || typeof value["day"] !== "string") return null;
  const { day, updatedAt, totalSeconds, hours, apps } = value;
  return typeof updatedAt === "string" &&
    isAmount(totalSeconds) &&
    isHours(hours) &&
    Array.isArray(apps) &&
    apps.every(
      (app) =>
        isRecord(app) &&
        typeof app["id"] === "string" &&
        typeof app["name"] === "string" &&
        isAmount(app["seconds"]) &&
        isHours(app["hours"]),
    )
    ? { day, updatedAt, totalSeconds, hours, apps: apps as ReadonlyArray<PhoneApp> }
    : null;
}

export function parseHabitAnswers(text: string): ReadonlyArray<HabitAnswer> {
  const value = parsed(text);
  return Array.isArray(value)
    ? value.filter(
        (answer): answer is HabitAnswer =>
          isRecord(answer) &&
          typeof answer["day"] === "string" &&
          typeof answer["app"] === "string" &&
          typeof answer["note"] === "string" &&
          ["work", "distraction", "neutral"].includes(answer["kind"] as string),
      )
    : [];
}

/** Apps that pull most people away. His own answer about an app wins over this list. */
const PULLS_AWAY: ReadonlySet<string> = new Set([
  "com.zhiliaoapp.musically",
  "com.facebook.facebook",
  "com.burbn.instagram",
  "com.burbn.barcelona",
  "com.google.ios.youtube",
  "com.atebits.tweetie2",
  "com.reddit.reddit",
  "com.netflix.netflix",
]);
export function kindOf(app: string, answers: ReadonlyArray<HabitAnswer>): AppKind {
  const said = answers.findLast((answer) => answer.app === app);
  return said?.kind ?? (PULLS_AWAY.has(app.toLowerCase()) ? "distraction" : "neutral");
}

const RECENT_DAYS = 3;
const FEWEST_USUAL_DAYS = 5;
const LONGEST_USUAL_DAYS = 14;
const MANY_SECONDS = 30 * 60;
const FOCUS_SECONDS = 10 * 60;
const LATE_MINUTES = 60;

const median = (values: ReadonlyArray<number>) => {
  const sorted = [...values].sort((left, right) => left - right);
  const middle = sorted.length >> 1;
  return sorted.length % 2 === 1 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2;
};

/** Seconds of the hours that lie wholly inside the given spans of minutes. */
function secondsWithin(
  hours: Readonly<Record<string, number>>,
  spans: ReadonlyArray<{ readonly from: number; readonly to: number }>,
) {
  return Object.entries(hours).reduce((sum, [hour, seconds]) => {
    const from = Number(hour) * 60;
    return spans.some((span) => span.from <= from && from + 60 <= span.to) ? sum + seconds : sum;
  }, 0);
}

const NIGHT_ENDS_HOUR = 4;
const EVENING_HOUR = 20;
const HARDLY_USED_SECONDS = 60;
/** The end of the last hour of use that night, in minutes from the day's midnight. Null when unknown. */
export function lastUseOf(day: PhoneDay, next: PhoneDay | null): number | null {
  const lastOf = (hours: PhoneDay["hours"], from: number, to: number) =>
    Math.max(
      -1,
      ...Object.entries(hours)
        .filter(
          ([hour, seconds]) =>
            Number(hour) >= from && Number(hour) < to && seconds >= HARDLY_USED_SECONDS,
        )
        .map(([hour]) => Number(hour)),
    );
  const afterMidnight = next ? lastOf(next.hours, 0, NIGHT_ENDS_HOUR) : -1;
  if (afterMidnight >= 0) return (24 + afterMidnight + 1) * 60;
  const evening = lastOf(day.hours, EVENING_HOUR, 24);
  return evening >= 0 ? (evening + 1) * 60 : null;
}

export type Change =
  | {
      readonly kind: "total" | "app" | "focus";
      /** Null for the whole phone. */
      readonly app: { readonly id: string; readonly name: string } | null;
      readonly secondsNow: number;
      readonly secondsUsual: number;
    }
  | { readonly kind: "late"; readonly minutesNow: number; readonly minutesUsual: number };

const dayAfter = (day: string) => {
  const [year, month, date] = day.split("-").map(Number);
  return new Date(Date.UTC(year!, month! - 1, date! + 1)).toISOString().slice(0, 10);
};

/**
 * What changed in the last three whole days against his own two weeks before. A change must be large
 * and present on all three days, so one odd day says nothing. Better and worse are both reported.
 */
export function changesOf(
  days: ReadonlyArray<PhoneDay>,
  today: string,
  focusSpans: (day: string) => ReadonlyArray<{ readonly from: number; readonly to: number }>,
): ReadonlyArray<Change> {
  const whole = days
    .filter(({ day }) => day < today)
    .sort((left, right) => left.day.localeCompare(right.day));
  const recent = whole.slice(-RECENT_DAYS);
  const usual = whole.slice(0, -RECENT_DAYS).slice(-LONGEST_USUAL_DAYS);
  if (recent.length < RECENT_DAYS || usual.length < FEWEST_USUAL_DAYS) return [];

  const compare = (amount: (day: PhoneDay) => number, least: number) => {
    const now = recent.map(amount);
    const secondsNow = median(now);
    const secondsUsual = median(usual.map(amount));
    const isAll =
      now.every((seconds) => seconds >= secondsUsual + least) ||
      now.every((seconds) => seconds <= secondsUsual - least);
    return isAll ? { secondsNow, secondsUsual } : null;
  };

  const names = new Map(
    whole.flatMap(({ apps }) => apps.map(({ id, name }) => [id, name] as const)),
  );
  const byApp = [...names].flatMap(([id, name]): ReadonlyArray<Change> => {
    const of = (day: PhoneDay) => day.apps.find((app) => app.id === id);
    const focus = compare(
      (day) => secondsWithin(of(day)?.hours ?? {}, focusSpans(day.day)),
      FOCUS_SECONDS,
    );
    if (focus && focus.secondsNow > focus.secondsUsual)
      return [{ kind: "focus", app: { id, name }, ...focus }];
    const app = compare((day) => of(day)?.seconds ?? 0, MANY_SECONDS);
    return app ? [{ kind: "app", app: { id, name }, ...app }] : [];
  });
  const total = compare(({ totalSeconds }) => totalSeconds, MANY_SECONDS);

  const nightOf = (day: PhoneDay) =>
    lastUseOf(day, days.find((other) => other.day === dayAfter(day.day)) ?? null);
  const nights = recent.map(nightOf);
  const usualNights = usual.map(nightOf).filter((minutes) => minutes !== null);
  const minutesUsual = usualNights.length >= FEWEST_USUAL_DAYS ? median(usualNights) : null;
  const isLater =
    minutesUsual !== null &&
    nights.every((minutes) => minutes !== null && minutes >= minutesUsual + LATE_MINUTES);

  const size = (change: Change) =>
    change.kind === "late" ? 0 : Math.abs(change.secondsNow - change.secondsUsual);
  return [
    ...byApp.sort(
      (left, right) =>
        Number(right.kind === "focus") - Number(left.kind === "focus") || size(right) - size(left),
    ),
    ...(isLater
      ? [
          {
            kind: "late",
            minutesNow: median(nights.map((minutes) => minutes!)),
            minutesUsual,
          } as const,
        ]
      : []),
    ...(total ? [{ kind: "total", app: null, ...total } as const] : []),
  ];
}

/** The one thing worth asking today: an app he uses more, and has said nothing about. */
export function questionOf(
  changes: ReadonlyArray<Change>,
  answers: ReadonlyArray<HabitAnswer>,
  today: string,
): Extract<Change, { readonly app: unknown }> | null {
  if (answers.some(({ day }) => day === today)) return null;
  for (const change of changes)
    if (
      change.kind !== "late" &&
      change.app !== null &&
      change.secondsNow > change.secondsUsual &&
      !answers.some(({ app }) => app === change.app!.id)
    )
      return change;
  return null;
}
