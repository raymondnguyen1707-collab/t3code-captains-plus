import { describe, expect, it } from "vite-plus/test";

import { answerTo, noteWithoutAnswer, saidSince, writtenAfter } from "./voiceTurn.logic";

type Items = Parameters<typeof answerTo>[0];
const user = (messageId: string) => ({ item: { type: "user_message", messageId, text: "?" } });
const said = (text: string, over = {}) => ({
  item: { type: "assistant_message", text, streaming: false, ...over },
});
const items = (...list: ReadonlyArray<unknown>) => list as unknown as Items;

describe("a spoken turn", () => {
  it("reads the last finished answer to this message, not an older one or a progress note", () => {
    const old = [user("a"), said("Cũ")];
    expect(answerTo(items(...old), "b")).toBeNull();
    expect(answerTo(items(...old, user("b")), "b")).toBeNull();
    const working = [...old, user("b"), said("Em xem lịch", { phase: "commentary" })];
    expect(answerTo(items(...working), "b")).toBeNull();
    expect(answerTo(items(...working, said("Đang", { streaming: true })), "b")).toBeNull();
    expect(answerTo(items(...working, said("Xong rồi anh")), "b")).toBe("Xong rồi anh");
  });

  it("opens screens from progress notes, and does not take a bare command for the answer", () => {
    const opening = [user("a"), said("[mở: news]", { phase: "commentary" })];
    expect(saidSince(items(...opening), "a")).toEqual(["[mở: news]"]);
    expect(answerTo(items(user("a"), said("[mở: news]")), "a")).toBeNull();
    expect(answerTo(items(user("a"), said("Tin đầu là Temu.\n[mở: news]")), "a")).toBe(
      "Tin đầu là Temu.",
    );
  });

  it("reads what is written while it is written, without progress notes", () => {
    const sofar = [
      user("a"),
      said("Để em xem", { phase: "commentary" }),
      said("Dạ có ạ."),
      said("Lúc ba", { streaming: true }),
    ];
    expect(writtenAfter(items(...sofar), "a")).toBe("Dạ có ạ.\nLúc ba");
    expect(writtenAfter(items(...sofar), "b")).toBe("");
  });

  it("says done only of a run that completed, after progress notes or a bare command", () => {
    const stopped = "Lượt này dừng mà em chưa trả lời được. Anh mở thread xem giúp em ạ.";
    expect(noteWithoutAnswer("completed", ["Để em xem"])).toBe("Xong rồi ạ.");
    expect(noteWithoutAnswer("completed", [])).toBe(stopped);
    expect(noteWithoutAnswer("failed", [])).toBe(stopped);
    // Failed, stopped by him or cancelled after it began to say what it was doing.
    for (const status of ["failed", "interrupted", "cancelled", "rolled_back", "waiting"])
      expect(noteWithoutAnswer(status, ["Để em xem"])).toBe(stopped);
  });
});
