import { describe, expect, it } from "vite-plus/test";

import {
  changesOf,
  kindOf,
  lastUseOf,
  parseHabitAnswers,
  parsePhoneDay,
  type PhoneDay,
  questionOf,
} from "./phoneHabits.ts";

const TIKTOK = "com.zhiliaoapp.musically";
const dayName = (index: number) => `2026-12-${String(index).padStart(2, "0")}`;
const day = (
  index: number,
  tiktok: Record<string, number>,
  rest: Record<string, number> = {},
): PhoneDay => {
  const sum = (hours: Record<string, number>) => Object.values(hours).reduce((a, b) => a + b, 0);
  const hours = { ...rest };
  for (const [hour, seconds] of Object.entries(tiktok)) hours[hour] = (hours[hour] ?? 0) + seconds;
  return {
    day: dayName(index),
    updatedAt: "",
    totalSeconds: sum(hours),
    hours,
    apps: [
      { id: TIKTOK, name: "TikTok", seconds: sum(tiktok), hours: tiktok },
      { id: "com.larksuite.lark", name: "Lark", seconds: sum(rest), hours: rest },
    ],
  };
};
const focus = () => [{ from: 9 * 60 + 15, to: 12 * 60 }];
const usual = Array.from({ length: 8 }, (_, index) =>
  day(index + 1, { "21": 600 }, { "14": 1800 }),
);
const TODAY = dayName(12);

describe("changes against his own usual days", () => {
  it("says nothing before there are enough days", () => {
    expect(changesOf(usual.slice(0, 7), TODAY, focus)).toEqual([]);
  });

  it("finds an app that moved into the deep work block", () => {
    const days = [
      ...usual,
      ...[9, 10, 11].map((index) => day(index, { "10": 1320, "21": 600 }, { "14": 1800 })),
    ];
    const changes = changesOf(days, TODAY, focus);
    expect(changes).toEqual([
      { kind: "focus", app: { id: TIKTOK, name: "TikTok" }, secondsNow: 1320, secondsUsual: 0 },
    ]);
    expect(questionOf(changes, [], TODAY)?.app?.name).toBe("TikTok");
  });

  it("ignores one odd day, and today, which is not over", () => {
    const odd = [
      day(9, { "21": 600 }, { "14": 1800 }),
      day(10, { "10": 9000 }),
      day(11, { "21": 600 }, { "14": 1800 }),
    ];
    expect(changesOf([...usual, ...odd, day(12, { "10": 20_000 })], TODAY, focus)).toEqual([]);
  });

  it("does not count an hour that is only partly deep work", () => {
    const days = [
      ...usual,
      ...[9, 10, 11].map((index) => day(index, { "9": 1320, "21": 600 }, { "14": 1800 })),
    ];
    expect(changesOf(days, TODAY, focus)).toEqual([]);
  });

  it("also reports what got better, and does not question it", () => {
    const heavy = Array.from({ length: 8 }, (_, index) => day(index + 1, { "21": 6000 }));
    const changes = changesOf(
      [...heavy, ...[9, 10, 11].map((index) => day(index, { "21": 600 }))],
      TODAY,
      focus,
    );
    expect(changes.map(({ kind }) => kind)).toEqual(["app", "total"]);
    expect(questionOf(changes, [], TODAY)).toBeNull();
  });

  it("sees three later nights, over midnight too", () => {
    const late = [9, 10, 11, 12].map((index) =>
      day(index, { "0": index === 9 ? 0 : 300, "21": 600 }, { "14": 1800 }),
    );
    expect(lastUseOf(late[0]!, late[1]!)).toBe(25 * 60);
    expect(changesOf([...usual, ...late], TODAY, focus)).toEqual([
      { kind: "late", minutesNow: 25 * 60, minutesUsual: 22 * 60 },
    ]);
  });
});

describe("his answers", () => {
  const changes = [
    { kind: "focus", app: { id: TIKTOK, name: "TikTok" }, secondsNow: 1320, secondsUsual: 0 },
  ] as const;
  const answer = { day: dayName(5), app: TIKTOK, kind: "work", note: "Tìm ref" } as const;
  it("settles an app for good, and allows one question a day", () => {
    expect(questionOf(changes, [answer], TODAY)).toBeNull();
    expect(questionOf(changes, [{ ...answer, app: "other", day: TODAY }], TODAY)).toBeNull();
    expect(questionOf(changes, [{ ...answer, app: "other" }], TODAY)).not.toBeNull();
  });
  it("wins over the built-in list, and the last one counts", () => {
    expect(kindOf(TIKTOK, [])).toBe("distraction");
    expect(kindOf("com.facebook.Facebook", [])).toBe("distraction");
    expect(kindOf(TIKTOK, [answer])).toBe("work");
    expect(kindOf(TIKTOK, [answer, { ...answer, kind: "neutral" }])).toBe("neutral");
  });
});

describe("files", () => {
  it("reads back what the phone wrote", () => {
    expect(parsePhoneDay(JSON.stringify(usual[0]))).toEqual(usual[0]);
    expect(
      parseHabitAnswers(
        JSON.stringify([{ day: "d", app: "a", kind: "work", note: "" }, { app: 1 }]),
      ),
    ).toHaveLength(1);
  });
  it("refuses half a file and wrong shapes", () => {
    expect(parsePhoneDay(JSON.stringify(usual[0]).slice(0, 40))).toBeNull();
    expect(parsePhoneDay(JSON.stringify({ ...usual[0], hours: { "25": 1 } }))).toBeNull();
    expect(parseHabitAnswers("")).toEqual([]);
  });
});
