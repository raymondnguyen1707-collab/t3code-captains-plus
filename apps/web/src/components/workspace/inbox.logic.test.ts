import { describe, expect, it } from "vite-plus/test";

import {
  EMPTY_INBOX,
  findConversations,
  lowerCount,
  readAll,
  readInbox,
  readPicture,
  receive,
  setRead,
  unreadOf,
} from "./inbox.logic";

const from = (sender: string, preview = "hi") =>
  ({ app: "whatsapp", sender, preview, noticeId: 1, at: 0 }) as const;
const key = (sender: string) => ({ app: "whatsapp", sender }) as const;
const two = receive(receive(EMPTY_INBOX, from("An"), false), from("Đức"), false);

describe("the conversations heard from notices", () => {
  it("keeps one for each sender, newest first", () => {
    const again = receive(two, from("An", "again"), false);
    expect(again.conversations.map((c) => [c.sender, c.preview, c.unread])).toEqual([
      ["An", "again", 2],
      ["Đức", "hi", 1],
    ]);
  });

  it("finds a name without its accents, and filters", () => {
    const filter = { query: "duc", isUnreadOnly: false, app: null };
    expect(findConversations(two, filter).map((c) => c.sender)).toEqual(["Đức"]);
    expect(findConversations(two, { ...filter, app: "zalo" })).toEqual([]);
    const read = setRead(two, key("Đức"), true, 0);
    expect(findConversations(read, { ...filter, query: "", isUnreadOnly: true })).toHaveLength(1);
  });

  it("reads back what it stored, and nothing else", () => {
    expect(readInbox(JSON.stringify(two))).toEqual(two);
    expect(readInbox('{"conversations":[{"app":"mail"}],"dismissed":{}}')).toEqual(EMPTY_INBOX);
    expect(readInbox("no")).toEqual(EMPTY_INBOX);
  });
});

describe("what is unread", () => {
  it("is the app's own count where T3 heard less", () => {
    expect(unreadOf(two, "whatsapp", 5)).toEqual({ total: 5, unheard: 3 });
    expect(unreadOf(two, "whatsapp", 0)).toEqual({ total: 2, unheard: 0 });
  });

  it("goes down when read here, and up again with a new message", () => {
    const read = setRead(two, key("An"), true, 2);
    expect(unreadOf(read, "whatsapp", 2).total).toBe(1);
    expect(unreadOf(receive(read, from("An"), false), "whatsapp", 2).total).toBe(2);
    expect(unreadOf(setRead(read, key("An"), false, 2), "whatsapp", 2).total).toBe(2);
    expect(
      unreadOf(
        readAll(two, ["whatsapp"], () => 5),
        "whatsapp",
        5,
      ).total,
    ).toBe(0);
  });

  it("follows the app when it was read there", () => {
    const read = readAll(two, ["whatsapp"], () => 5);
    expect(unreadOf(lowerCount(read, "whatsapp", 0), "whatsapp", 3).total).toBe(3);
    expect(unreadOf(lowerCount(two, "whatsapp", 0), "whatsapp", 0).total).toBe(0);
  });
});

it("takes a picture only as an image address", () => {
  expect(readPicture("data:image/webp;base64,AA")).toBe("data:image/webp;base64,AA");
  expect(readPicture("https://cdn.test/a.png")).toBe("https://cdn.test/a.png");
  for (const value of ["javascript:alert(1)", "data:text/html,x", "", null, 3])
    expect(readPicture(value)).toBeNull();
});
