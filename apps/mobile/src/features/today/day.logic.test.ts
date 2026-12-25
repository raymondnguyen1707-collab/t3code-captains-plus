import type { Entry } from "@t3tools/shared/dayPlan";
import { describe, expect, it } from "vite-plus/test";

import { awayText, headlineOf, putOffOf } from "./day.logic";

const entry = (title: string, from: number, to: number): Entry => ({
  id: title,
  title,
  from,
  to,
  kind: "focus",
  link: null,
});
const day = { now: null, next: null, minute: 600, done: 0, total: 3, isKnown: true };

describe("day headline", () => {
  it("counts down the running block", () => {
    const text = headlineOf({
      ...day,
      now: entry("Làm việc sâu", 555, 720),
      next: entry("Nghỉ", 720, 780),
    });
    expect(text).toEqual({
      number: "2:00",
      title: "Làm việc sâu đến 12:00",
      detail: "Tiếp theo: Nghỉ, 12:00",
    });
    expect(headlineOf({ ...day, minute: 715, now: entry("a", 555, 720) }).number).toBe("0:05");
  });
  it("closes the day only when nothing is left in the evening", () => {
    expect(headlineOf({ ...day, minute: 1200, done: 2 }).detail).toBe("Anh đã xong 2 trên 3 việc.");
    expect(headlineOf({ ...day, minute: 1200, next: entry("Họp", 1260, 1320) }).title).toBe(
      "Đang ngoài khung giờ.",
    );
    expect(headlineOf({ ...day, isKnown: false }).title).toBe("Chưa lấy được lịch hôm nay.");
    expect(headlineOf(day).title).toBe("Hôm nay không có lịch.");
  });
});

it("puts a reminder off by ten minutes under a name a new plan does not cancel", () => {
  const now = new Date("2026-12-25T08:00:00.000Z");
  const words = { title: "Làm việc sâu", body: "Cất điện thoại" };
  const later = putOffOf({ id: "captains:0:focus", ...words }, now);
  expect(later).toEqual({
    id: "captains-later:0:focus",
    at: new Date("2026-12-25T08:10:00.000Z"),
    ...words,
  });
  expect(putOffOf(later!, now)?.id).toBe(later!.id);
  expect(putOffOf({ id: "agent:1", ...words }, now)).toBeNull();
});

describe("words while the Mac is away", () => {
  const now = new Date(2026, 11, 25, 9, 40);
  it("says when the copy is from, and that another day's copy has no plan", () => {
    expect(awayText(new Date(2026, 11, 25, 7, 5), now)).toContain("lưu lúc 07:05");
    expect(awayText(new Date(2026, 11, 24, 23, 12), now)).toContain("lưu ngày 24/12");
    expect(awayText(null, now)).not.toContain("lưu");
  });
});
