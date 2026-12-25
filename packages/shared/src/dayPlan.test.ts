// oxlint-disable effecttsgo/global-date -- Local calendar days and clock times, the same on phone and Mac.
import { describe, expect, it } from "vite-plus/test";

import { type Block, remindersOf } from "./dayPlan.ts";

const block = (id: string, kind: Block["kind"], start: string, days = [1, 2, 3, 4, 5]): Block => ({
  id,
  title: id,
  kind,
  days,
  start,
  end: "23:00",
});
const routine = [
  block("plan", "plan", "08:30"),
  block("deep", "focus", "09:15"),
  block("lunch", "break", "12:00"),
  block("review", "review", "17:10"),
];
const friday = new Date(2026, 11, 25, 9, 0);

describe("reminders", () => {
  it("names today's task, skips what is over and the days off", () => {
    const reminders = remindersOf(friday, routine, ["Chọn tester"], 4);
    expect(reminders.map(({ id }) => id)).toEqual([
      "captains:0:deep",
      "captains:0:review",
      "captains:3:plan",
      "captains:3:deep",
      "captains:3:review",
    ]);
    expect(reminders[0]).toMatchObject({
      at: new Date(2026, 11, 25, 9, 15),
      body: "Việc đang chờ: Chọn tester",
    });
    expect(reminders[3]!.body).not.toContain("tester");
  });
  it("stays under the 64 that iOS keeps", () => {
    expect(remindersOf(friday, routine, []).length).toBeLessThan(64);
  });
});
