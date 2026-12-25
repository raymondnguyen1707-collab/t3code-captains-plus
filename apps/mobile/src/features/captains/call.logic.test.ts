import { describe, expect, it } from "vite-plus/test";

import { endOf, isAwayAt, replyTo } from "./call.logic";

describe("endOf", () => {
  it("sends only words that were being recorded with the finger still on the button", () => {
    expect(endOf("recording", false)).toBe("send");
    expect(endOf("recording", true)).toBe("drop");
    // The recording can end by itself, at its longest or when a call comes in.
    expect(endOf("transcribing", false)).toBe("send");
    expect(endOf("preparing", false)).toBe("short");
    expect(endOf("preparing", true)).toBe("drop");
    expect(endOf("error", false)).toBe("drop");
    expect(endOf("idle", false)).toBe("drop");
  });
});

it("needs a clear move to drop the words", () => {
  expect(isAwayAt(20, -30)).toBe(false);
  expect(isAwayAt(-80, -80)).toBe(true);
});

describe("replyTo", () => {
  const said = (text: string, status = "completed") => ({
    type: "assistant_message",
    status,
    messageId: "a",
    text,
  });
  const asked = { type: "user_message", messageId: "mine", text: "Hôm nay còn gì?" };

  it("takes the latest finished answer after his message", () => {
    expect(replyTo([said("cũ"), asked, said("một"), said("hai")], "mine")).toBe("hai");
  });
  it("shows nothing older and nothing half written", () => {
    expect(replyTo([said("cũ"), asked], "mine")).toBeNull();
    expect(replyTo([asked, said("đang viết", "running")], "mine")).toBeNull();
    expect(replyTo([said("cũ")], "mine")).toBeNull();
  });
});
