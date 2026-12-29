import { describe, expect, it } from "vite-plus/test";

import { readNotices, readSize, sizeWithin, unreadIn } from "./messages.logic";

describe("unread messages in a title", () => {
  it("reads each app's own way of writing the count", () => {
    expect(unreadIn("whatsapp", "(3) WhatsApp")).toBe(3);
    expect(unreadIn("telegram", "Telegram Web (12)")).toBe(12);
    expect(unreadIn("telegram", "2 notifications")).toBe(2);
    expect(unreadIn("zalo", "(5+) Zalo - Name")).toBe(5);
    expect(unreadIn("slack", "general (Channel) - Team - 4 new items - Slack")).toBe(4);
  });

  it("does not take another number for a count", () => {
    expect(unreadIn("whatsapp", "WhatsApp")).toBe(0);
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

describe("the size of the window", () => {
  it("stays in its room and large enough to read", () => {
    const room = { width: 900, height: 700 };
    expect(sizeWithin({ width: 1040, height: 780 }, room)).toEqual(room);
    expect(sizeWithin({ width: 10, height: 10 }, room)).toEqual({ width: 380, height: 360 });
    expect(sizeWithin({ width: 10, height: 10 }, { width: 300, height: 200 })).toEqual({
      width: 300,
      height: 200,
    });
  });

  it("reads back only a size that makes sense", () => {
    const size = { width: 700, height: 600 };
    expect(readSize(size)).toEqual(size);
    expect(readSize({ width: "7", height: 1 })).toBeNull();
    expect(readSize(null)).toBeNull();
  });
});
