import { describe, expect, it } from "vite-plus/test";

import type { SkillVersion } from "../companion/memory";
import { addableApps, durationText, failureText, stepsText, viewOf } from "./memory.logic";

const version = (n: number, trust: SkillVersion["trust"], good = 0): SkillVersion => ({
  n,
  trust,
  good,
  bad: 0,
  phrases: ["bắt đầu ngày"],
  steps: [],
  source: "test",
  createdAt: "2026-12-25T01:00:00Z",
});
const skill = (current: number, ...versions: ReadonlyArray<SkillVersion>) => ({
  id: "a",
  name: "A",
  current,
  versions,
});

describe("a skill as he sees it", () => {
  it("waits for him before it runs", () => {
    const view = viewOf(skill(0, version(1, "proposed")));
    expect(view.active).toBeNull();
    expect(view.waiting?.n).toBe(1);
  });

  it("keeps the old version running while a new one waits", () => {
    const view = viewOf(skill(1, version(1, "approved"), version(2, "proposed")));
    expect([view.active?.n, view.waiting?.n]).toEqual([1, 2]);
    expect(view.earlier).toEqual([]);
  });

  it("does not offer an old proposal that a newer version passed", () => {
    expect(viewOf(skill(3, version(2, "proposed"), version(3, "approved"))).waiting).toBeNull();
  });

  it("offers trust only after three good runs, and only once", () => {
    expect(viewOf(skill(1, version(1, "approved", 2))).canBeTrusted).toBe(false);
    expect(viewOf(skill(1, version(1, "approved", 3))).canBeTrusted).toBe(true);
    expect(viewOf(skill(1, version(1, "trusted", 9))).canBeTrusted).toBe(false);
  });

  it("goes back only to versions he approved", () => {
    const view = viewOf(
      skill(
        4,
        version(1, "approved"),
        version(2, "proposed"),
        version(3, "trusted"),
        version(4, "approved"),
      ),
    );
    expect(view.earlier.map(({ n }) => n)).toEqual([3, 1]);
  });
});

describe("words for him", () => {
  it("reads steps as one sentence", () => {
    expect(
      stepsText([
        { kind: "open", target: "Mở Rộng" },
        { kind: "page", target: "https://www.example.com/" },
        { kind: "quit", target: "Safari" },
      ]),
    ).toBe("Mở Mở Rộng, rồi mở trang example.com, rồi đóng Safari");
  });

  it("offers only open apps that are not watched yet, by name", () => {
    expect(
      addableApps({ apps: ["a"], open: ["a", "c", "b"], names: { a: "A", b: "Ảnh", c: "Zalo" } }),
    ).toEqual([
      { id: "b", name: "Ảnh" },
      { id: "c", name: "Zalo" },
    ]);
  });

  it("says why the helper refused", () => {
    expect(failureText(new Error("x", { cause: { error: "secret" } }))).toContain("mật khẩu");
    expect(failureText(new Error("x", { cause: { error: "new reason" } }))).toContain("Thử lại");
    expect(failureText(new TypeError("Failed to fetch"))).toContain("Thử lại");
  });

  it("shows short and long times", () => {
    expect([durationText(82), durationText(1450)]).toEqual(["82 ms", "1,4 giây"]);
  });
});
