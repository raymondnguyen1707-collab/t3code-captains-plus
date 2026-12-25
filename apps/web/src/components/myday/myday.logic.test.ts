import { describe, expect, it } from "vite-plus/test";

import type { Block } from "../companion/companion";
import { entriesOf, lengthText, nowAndNext, problemOf } from "./myday.logic";

const block = (id: string, start: string, end: string, days = [1, 2, 3, 4, 5]): Block => ({
  id,
  title: id,
  kind: "focus",
  days,
  start,
  end,
});
const THURSDAY = new Date(2026, 11, 24, 9, 30);
const meeting = (id: string, start: string, end: string) => ({
  id,
  title: id,
  start,
  end,
  link: "https://lark/event",
  meeting: null,
});
const local = (hour: number, day = 24) => new Date(2026, 11, day, hour).toISOString();

describe("my day", () => {
  it("shows the day's blocks and meetings in order, and only that weekday's", () => {
    const entries = entriesOf(
      THURSDAY,
      [
        block("late", "13:00", "15:00"),
        block("early", "08:30", "12:00"),
        block("sat", "08:00", "12:00", [6]),
      ],
      [meeting("call", local(10), local(11))],
    );
    expect(entries.map(({ id }) => id)).toEqual(["early", "lark:call", "late"]);
    expect(entries[1]).toMatchObject({ from: 600, to: 660, link: "https://lark/event" });
  });

  it("cuts a meeting that crosses midnight and keeps an all-day event on its own day", () => {
    const entries = entriesOf(
      THURSDAY,
      [],
      [
        meeting("overnight", local(22, 23), local(1)),
        meeting("all-day", "2026-12-24", "2026-12-25"),
        meeting("yesterday", local(8, 23), local(9, 23)),
      ],
    );
    expect(entries.map(({ id, from, to }) => [id, from, to])).toEqual([
      ["lark:overnight", 0, 60],
      ["lark:all-day", 0, 1440],
    ]);
  });

  it("puts a meeting before the block it falls in, and an all-day event before neither", () => {
    const entries = entriesOf(
      THURSDAY,
      [block("focus", "08:30", "12:00"), block("later", "13:00", "14:00")],
      [meeting("all-day", "2026-12-24", "2026-12-25"), meeting("call", local(10), local(11))],
    );
    const at = (minute: number) => {
      const { now, next } = nowAndNext(entries, minute);
      return [now?.id, next?.id];
    };
    expect(at(9 * 60)).toEqual(["focus", "lark:call"]);
    expect(at(10 * 60)).toEqual(["lark:call", "later"]);
    expect(at(12 * 60)).toEqual([undefined, "later"]);
    expect(at(14 * 60)).toEqual([undefined, undefined]);
  });

  it("refuses a block without a name, a day or a length", () => {
    expect(problemOf(block("ok", "08:00", "09:00"))).toBeNull();
    expect(problemOf(block(" ", "08:00", "09:00"))).toBe("title");
    expect(problemOf(block("a", "09:00", "09:00"))).toBe("time");
    expect(problemOf(block("a", "", "09:00"))).toBe("time");
    expect(problemOf(block("a", "08:00", "09:00", []))).toBe("days");
  });

  it("writes lengths", () => {
    expect([5, 60, 125].map(lengthText)).toEqual(["5 phút", "1 giờ", "2 giờ 5 phút"]);
  });
});
