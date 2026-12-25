import { describe, expect, it } from "vite-plus/test";

import type { Block, Plan } from "../companion/companion";
import {
  actionsIn,
  appNamed,
  commandOf,
  contextOf,
  handsNote,
  isForHands,
  isGoodbye,
  momentOf,
  objectionTo,
  verdictOf,
  withoutCommands,
} from "./assistant.logic";

const opens = (words: string) => {
  const action = commandOf(words);
  return action?.do === "open" ? [action.screen, action.detail].filter(Boolean).join(" ") : action;
};

describe("a request to open something", () => {
  it("understands how he says it", () => {
    for (const words of ["News", "Mở news.", "Em ơi, mở tin tức cho anh nhé!", "Anh muốn đọc news"])
      expect(opens(words)).toBe("news");
    expect(opens("đọc tin AI cho anh")).toBe("news ai");
    expect(opens("mở trang tin thương mại điện tử đi em")).toBe("news ecom");
    expect(opens("Mở lịch hôm nay")).toBe("day today");
    expect(opens("mở ngày của anh")).toBe("day today");
    expect(opens("mở lịch")).toBe("calendar");
    expect(opens("mở cài đặt giọng nói")).toBe("settings voice");
    expect(opens("mở giao diện Brain lên")).toBe("brain");
    expect(opens("mở ChatGPT đi em")).toBe("workspace chatgpt");
    expect(opens("mở NotebookLLM")).toBe("workspace notebooklm");
    expect(opens("mở X lên")).toBe("workspace x");
    expect(commandOf("Đóng lại đi")).toEqual({ do: "close" });
    expect(commandOf("Tìm Hard Rules trong Brain")).toEqual({ do: "search", query: "Hard Rules" });
  });

  it("reads the same words typed as separate letters and marks", () => {
    expect(opens("mở tin tức".normalize("NFD"))).toBe("news");
  });

  it("leaves everything else to the assistant", () => {
    for (const words of [
      "",
      "Mở news rồi tóm tắt cho anh",
      "Tin nào quan trọng nhất hôm nay?",
      "Mở thread UGC đang chạy",
      "Anh không muốn mở news",
      "em",
    ])
      expect(commandOf(words)).toBeNull();
  });
});

describe("a job for the mouse and keyboard", () => {
  it("starts at once when it is plain", () => {
    for (const words of [
      "Trên màn hình đang có gì?",
      "Em ơi, đọc màn hình giúp anh",
      "Bấm nút Lọc giúp anh",
      "Cuộn xuống đi em",
      "Mở Safari tìm thời tiết Hà Nội",
      "vào trang web của Apple",
      "Tìm quán cà phê gần đây trên Google",
      "mở máy tính".normalize("NFD"),
    ])
      expect(isForHands(words), words).toBe(true);
  });

  it("goes to the assistant when it sends, deletes, buys, is private or is doubtful", () => {
    for (const words of [
      "Bấm nút Đăng công khai",
      "Bấm gửi đi em",
      "Mở Safari mua cái này cho anh",
      "Bấm nút xóa",
      "Mở Chrome vào Gmail",
      "Mở Safari vào YouTube",
      "Mở thread UGC đang chạy",
      "Hôm nay anh có lịch gì?",
      "Doanh thu hôm qua bao nhiêu?",
      "thế con này là em dùng con nào",
      "không phải",
      "",
    ])
      expect(isForHands(words), words).toBe(false);
  });

  it("takes a correction only during a run", () => {
    expect(isForHands("Ý anh là cái thứ hai", true)).toBe(true);
    expect(isForHands("Ý anh là cái thứ hai")).toBe(false);
    expect(isForHands("Ý anh là xóa cái thứ hai", true)).toBe(false);
    expect(isForHands("hôm nay trời đẹp", true)).toBe(false);
  });

  it("finds the name of an app", () => {
    expect(appNamed("Mở Safari giúp anh nhé")).toBe("safari");
    expect(appNamed("Em ơi mở app Text Edit lên")).toBe("text edit");
    expect(appNamed("Mở Safari rồi tìm thời tiết Hà Nội")).toBeNull();
    expect(appNamed("Safari là gì")).toBeNull();
  });

  it("can be asked for by the assistant, and is told to it in one line", () => {
    expect(actionsIn("Em làm ngay ạ.\n[máy: mở Numbers, đọc ô B2]")).toEqual([
      { do: "hands", request: "mở Numbers, đọc ô B2" },
    ]);
    expect(handsNote("đọc trang", "xong: a]\n[xong: p1]")).toBe(
      "[vừa làm trên máy: đọc trang → xong: a xong: p1]",
    );
  });
});

describe("commands in an answer", () => {
  it("runs known ones and never says them", () => {
    const answer = "[mở: news ecom]\nTin đầu là Temu.\n[xong: p1]\n[Mở: thread mcp:launch:1a]";
    expect(actionsIn(answer)).toEqual([
      { do: "open", screen: "news", detail: "ecom" },
      { do: "done", id: "p1", isDone: true },
      { do: "open", screen: "thread", detail: "mcp:launch:1a" },
    ]);
    expect(withoutCommands(answer)).toBe("Tin đầu là Temu.");
    expect(actionsIn("[mở: brain 05_Decisions/A [b].md]")).toEqual([
      { do: "open", screen: "brain", detail: "05_Decisions/A [b].md" },
    ]);
  });

  it("ignores unknown screens and brackets inside a sentence", () => {
    expect(actionsIn("[mở: constructor]\n[mở: thread]\nAnh gõ [mở: news] nhé")).toEqual([]);
    expect(withoutCommands("Anh gõ [mở: news] nhé")).toBe("Anh gõ [mở: news] nhé");
  });
});

const block = (kind: Block["kind"], start: string, end: string): Block => ({
  id: kind,
  title: kind === "focus" ? "Làm việc sâu" : kind,
  kind,
  days: [1, 2, 3, 4, 5],
  start,
  end,
});
const plan: Plan = {
  note: "",
  priorities: [
    { id: "p1", title: "Duyệt video", why: "" },
    { id: "p2", title: "Chốt brief", why: "" },
  ],
  learning: null,
  habits: [],
  review: null,
};
const day = {
  routine: [
    block("focus", "09:15", "12:00"),
    block("break", "12:00", "13:00"),
    block("work", "13:00", "15:00"),
  ],
  done: ["p1"],
  plan,
  lark: null,
  activity: { totals: { distraction: 1500 }, streakSeconds: 1200 },
};
const at = (hours: number, minutes: number) => new Date(2026, 11, 24, hours, minutes);
const news = { do: "open", screen: "news", detail: null } as const;

describe("arguing back", () => {
  it("objects to news during focus and names the work that waits", () => {
    const objection = objectionTo(news, momentOf(at(10, 30), day));
    expect(objection).toContain("còn 1 giờ 30 phút");
    expect(objection).toContain("Chốt brief");
    expect(objection).not.toContain("Duyệt video");
  });

  it("objects at other work only after a long distraction, and never at rest or for other screens", () => {
    expect(objectionTo(news, momentOf(at(13, 30), day))).toContain("20 phút liền");
    const steady = { ...day, activity: { totals: {}, streakSeconds: 60 } };
    expect(objectionTo(news, momentOf(at(13, 30), steady))).toBeNull();
    expect(objectionTo(news, momentOf(at(12, 30), day))).toBeNull();
    expect(objectionTo(news, momentOf(at(20, 0), day))).toBeNull();
    expect(
      objectionTo({ do: "open", screen: "brain", detail: null }, momentOf(at(10, 0), day)),
    ).toBeNull();
  });

  it("takes his answer, whichever way", () => {
    expect(["Vẫn mở", "mở đi em", "Ừ", "cứ mở đi"].map(verdictOf)).toEqual(Array(4).fill("go"));
    expect(
      ["Thôi", "không", "quay lại làm việc", "để sau nhé", "Làm việc trước"].map(verdictOf),
    ).toEqual(Array(5).fill("stay"));
    expect(verdictOf("Anh cần tin về Temu cho cuộc họp")).toBeNull();
  });

  it("tells the assistant about the moment", () => {
    expect(contextOf(momentOf(at(10, 30), day), "/news", "A.md")).toBe(
      "[lúc này: 10:30, khung Làm việc sâu (focus) tới 12:00, chưa xong: p2 Chốt brief, sao nhãng hôm nay 25 phút, đang liền 20 phút]\n[màn hình: /news]\n[đang mở: A.md]",
    );
  });
});

describe("the end of a talk", () => {
  const asks = "Em đánh dấu xong rồi. Anh cần em làm gì nữa không ạ?";
  it("ends when he needs nothing else", () => {
    for (const words of ["Thôi", "Không em", "không cần đâu", "Hết rồi, cảm ơn em", "ok em"])
      expect(isGoodbye(words, asks)).toBe(true);
  });
  it("goes on when he asks for more, or answers another question", () => {
    expect(isGoodbye("không, mở thread đó ra", asks)).toBe(false);
    expect(isGoodbye("thôi", "Em nhắn Khoa luôn nhé ạ?")).toBe(false);
    expect(isGoodbye("thôi", "Hôm nay không còn gì nữa. Em nhắn Khoa nhé ạ?")).toBe(false);
    expect(isGoodbye("thôi", null)).toBe(false);
  });
});
