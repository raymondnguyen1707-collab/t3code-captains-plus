import { describe, expect, it } from "vite-plus/test";

import {
  accountLabel,
  accountProfile,
  isMessagePanel,
  MESSAGES_PROFILE,
  messagePanelId,
  nextAccount,
  NO_ACCOUNTS,
  readAccounts,
  readNotices,
  readSize,
  renamed,
  sizeWithin,
  unreadIn,
} from "./messages.logic";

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

describe("accounts", () => {
  it("keeps the first sign-in where it was, and gives more their own cookies", () => {
    expect(accountProfile("whatsapp")).toBe(MESSAGES_PROFILE);
    expect(accountProfile("whatsapp~2")).not.toBe(MESSAGES_PROFILE);
    expect(isMessagePanel(messagePanelId("whatsapp~2"))).toBe(true);
    expect(isMessagePanel("messages-whatsapp~x")).toBe(false);
  });

  it("numbers them, and names them where there is more than one", () => {
    const second = nextAccount("whatsapp", NO_ACCOUNTS);
    const two = { added: [second], names: {} };
    expect(second).toBe("whatsapp~2");
    expect(nextAccount("whatsapp", two)).toBe("whatsapp~3");
    expect(accountLabel("whatsapp", NO_ACCOUNTS)).toBe("WhatsApp");
    expect(accountLabel(second, two)).toBe("WhatsApp · Tài khoản 2");
    expect(accountLabel(second, renamed(two, second, " Bán hàng "))).toBe("WhatsApp · Bán hàng");
  });

  it("reads back only accounts of apps it knows", () => {
    expect(
      readAccounts({
        added: ["whatsapp~2", "whatsapp~2", "whatsapp", "mail~2", "zalo~1", 3],
        names: { "whatsapp~2": "A", "mail~2": "B", zalo: 4 },
      }),
    ).toEqual({ added: ["whatsapp~2"], names: { "whatsapp~2": "A" } });
    expect(readAccounts("no")).toEqual(NO_ACCOUNTS);
  });
});

describe("the size of the window", () => {
  it("stays in its room and large enough to read", () => {
    const room = { width: 900, height: 700 };
    expect(sizeWithin({ width: 1040, height: 780 }, room)).toEqual(room);
    expect(sizeWithin({ width: 10, height: 10 }, room)).toEqual({ width: 640, height: 420 });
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
