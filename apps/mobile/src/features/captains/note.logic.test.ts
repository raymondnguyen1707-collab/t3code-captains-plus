import { describe, expect, it } from "vite-plus/test";

import { excerptOf, placeOfNote, savedText } from "./note.logic";

describe("brain notes on the phone", () => {
  it("finds notes in the vault and skills beside it", () => {
    expect(placeOfNote("/w", "05_Decisions/A.md")).toEqual({
      cwd: "/w/01_brain",
      relativePath: "05_Decisions/A.md",
    });
    expect(placeOfNote("/w", "@skills/x/SKILL.md")).toEqual({
      cwd: "/w/03_agents/skills",
      relativePath: "x/SKILL.md",
    });
  });
  it("shows words, not Markdown", () => {
    const note =
      "---\nid: 1\n---\n\n# Tên\n\n**Kết luận** ở [[A/B|đây]] và [kia](x.md).\n\n- Một\n";
    expect(excerptOf(note)).toBe("Kết luận ở đây và kia.\n\nMột");
    expect(excerptOf("chữ ".repeat(600)).length).toBeLessThanOrEqual(901);
  });
  it("says when the shown Brain is a copy", () => {
    const now = new Date(2026, 11, 25, 9, 40);
    const morning = new Date(2026, 11, 25, 8, 5);
    expect(savedText(morning, now, true)).toBe(
      "Chưa nối được máy Mac.\nĐây là bản em lưu lúc 08:05 ạ.",
    );
    expect(savedText(new Date(2026, 11, 24, 23, 0), now, false)).toBe(
      "Đây là bản em lưu ngày 24/12 ạ.",
    );
    expect(savedText(null, now, true)).toBe("Chưa nối được máy Mac.");
  });
});
