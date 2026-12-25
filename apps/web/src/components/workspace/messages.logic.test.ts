import { describe, expect, it } from "vite-plus/test";

import { readNotices, unreadIn } from "./messages.logic";

describe("unread messages in a title", () => {
  it("reads each app's own way of writing the count", () => {
    expect(unreadIn("whatsapp", "(3) WhatsApp")).toBe(3);
    expect(unreadIn("telegram", "Telegram Web (12)")).toBe(12);
    expect(unreadIn("telegram", "2 notifications")).toBe(2);
    expect(unreadIn("zalo", "(5+) Zalo - Name")).toBe(5);
    expect(unreadIn("slack", "general (Channel) - Team - 4 new items - Slack")).toBe(4);
    expect(unreadIn("linear", "(1) Inbox")).toBe(1);
  });

  it("does not take another number for a count", () => {
    expect(unreadIn("whatsapp", "WhatsApp")).toBe(0);
    expect(unreadIn("linear", "ABC-12 Fix login (2)")).toBe(0);
    expect(unreadIn("slack", "team-2024 (Channel) - Team - Slack")).toBe(0);
  });
});

describe("notices from a page", () => {
  it("keeps text only, in one line and not too long", () => {
    const [notice] = readNotices([{ id: 1, title: " An\n Nguyen ", body: "x".repeat(900) }]);
    expect(notice).toMatchObject({ id: 1, title: "An Nguyen" });
    expect(notice!.body).toHaveLength(300);
  });

  it("leaves out what is not a notice", () => {
    for (const value of [null, "x", {}, [null, 3, { id: "1", title: "a" }, { id: 1 }]])
      expect(readNotices(value)).toEqual([]);
  });
});
