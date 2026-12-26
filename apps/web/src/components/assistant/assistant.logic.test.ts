import { describe, expect, it } from "vite-plus/test";

import type { Block, Plan } from "../companion/companion";
import {
  actionsIn,
  answerNow,
  appNamed,
  appToQuit,
  commandOf,
  contextOf,
  handsNote,
  isForHands,
  isGoodbye,
  isImpatient,
  isWholeCommand,
  pageByHand,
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
    expect(opens("mở trang trí nhớ đi em")).toBe("day memory");
    expect(opens("Em nhớ gì về anh")).toBe("day memory");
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

const goesTo = (words: string) => {
  const action = commandOf(words);
  return action?.do === "page" ? action.url : null;
};

describe("a web page", () => {
  it("opens by the name he says", () => {
    for (const words of ["mở youtube đi", "Mở YouTube.", "ok mở you tube đi em", "ờ mở youtube"])
      expect(goesTo(words), words).toBe("https://www.youtube.com/");
    expect(goesTo("mở google")).toBe("https://www.google.com/");
    expect(goesTo("Mở Gmail cho anh")).toBe("https://mail.google.com/");
    expect(goesTo("vào google docs")).toBe("https://docs.google.com/document/");
  });

  it("opens in the default browser when he names it, however it was written down", () => {
    for (const words of [
      "mở YouTube trên ego live",
      "Mở YouTube trên trình duyệt ego lite đi em",
      "mở youtube bằng trình duyệt",
      "mở ego lite vào youtube",
      "mở ego rồi vào youtube",
    ]) {
      expect(goesTo(words), words).toBe("https://www.youtube.com/");
      expect(isWholeCommand(words), words).toBe(true);
    }
    expect(goesTo("tìm nhạc trẻ trên youtube bằng ego lite")).toContain("results?search_query=");
    expect(goesTo("mở bài đầu tiên trên ego lite")).toBeNull();
    expect(
      pageByHand("mở YouTube trên trình duyệt ego lite, xong khi trang chủ YouTube hiện ra"),
    ).toMatchObject({ do: "page", site: "YouTube" });
    expect(pageByHand("mở YouTube trên ego lite rồi bấm clip đầu tiên")).toBeNull();
  });

  it("tells impatience from a new request", () => {
    for (const words of [
      "lâu thế nhỏ",
      "Sao lâu thế nhỉ?",
      "lâu quá em",
      "nhanh lên em",
      "xong chưa",
    ])
      expect(isImpatient(words), words).toBe(true);
    for (const words of ["mở lịch", "video này dài lâu quá thì cắt", "thôi"])
      expect(isImpatient(words), words).toBe(false);
  });

  it("searches when that is all he wants", () => {
    const query = encodeURIComponent("nhạc trẻ 2030");
    for (const words of [
      "Tìm nhạc trẻ 2030 trên YouTube",
      "mở youtube tìm nhạc trẻ 2030 đi em",
      "Mở YouTube rồi tìm nhạc trẻ 2030",
    ])
      expect(goesTo(words), words).toBe(`https://www.youtube.com/results?search_query=${query}`);
    expect(goesTo("tìm quán cà phê gần đây trên Google")).toContain(
      "google.com/search?q=qu%C3%A1n",
    );
  });

  it("leaves longer work, and a site only named, to the assistant", () => {
    for (const words of [
      "Google",
      "youtube",
      "tìm giá vàng trên google rồi tóm tắt cho anh",
      "mở youtube tìm nhạc rồi mở bài đầu tiên",
      "youtube là gì",
      "mở Safari vào YouTube",
    ])
      expect(commandOf(words), words).toBeNull();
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
      "mở clip đầu tiên",
      "Ok chọn kết quả thứ hai đi em",
    ])
      expect(isForHands(words), words).toBe(true);
  });

  it("starts at once for the view of the app in front", () => {
    for (const words of [
      "Xem dạng danh sách",
      "chọn dạng biểu tượng giúp anh",
      "Đổi sang dạng cột đi em",
      "ẩn thanh bên",
      "Hiện thanh bên nhé.",
      "phóng to",
      "Thu nhỏ đi em",
      "xem kích thước thật",
    ])
      expect(isForHands(words), words).toBe(true);
    for (const words of [
      "xem danh sách đơn hàng",
      "xem dạng danh sách công việc hôm nay",
      "trình bày dạng danh sách cho anh",
      "đừng ẩn thanh bên",
      "lưu đi em",
      "hoàn tác",
    ])
      expect(isForHands(words), words).toBe(false);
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

  it("finds the app to close", () => {
    expect(appToQuit("ok đóng safari đi")).toBe("safari");
    expect(appToQuit("Tắt ứng dụng Linear giúp anh")).toBe("linear");
    expect(appToQuit("đóng terminal")).toBeNull();
    expect(appToQuit("đóng Safari rồi mở Linear cho anh xem")).toBeNull();
    expect(appNamed("ờ mở ego browser")).toBe("ego browser");
  });

  it("knows a whole command from half of one", () => {
    for (const words of ["mở youtube", "Mở google.", "mở clip đầu tiên", "đóng safari", "mở news"])
      expect(isWholeCommand(words), words).toBe(true);
    for (const words of ["đóng", "mở", "tắt", "mở cái", "mở thread", "lịch", "hôm nay", ""])
      expect(isWholeCommand(words), words).toBe(false);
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

  it("objects to sites that distract, and to no other", () => {
    const at1030 = momentOf(at(10, 30), day);
    expect(objectionTo(commandOf("mở youtube")!, at1030)).toContain("vẫn muốn mở YouTube");
    expect(objectionTo(commandOf("mở google")!, at1030)).toBeNull();
    expect(objectionTo(commandOf("mở youtube")!, momentOf(at(12, 30), day))).toBeNull();
  });

  it("takes his answer, whichever way", () => {
    for (const words of ["à đúng rồi mở luôn", "ạ ok", "Ok em", "thôi mở đi"])
      expect(verdictOf(words), words).toBe("go");
    for (const words of ["à thôi", "dạ không"]) expect(verdictOf(words), words).toBe("stay");
    for (const words of ["đúng rồi thôi", "thôi được rồi", "mở gì"])
      expect(verdictOf(words), words).toBeNull();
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

describe("what needs no assistant", () => {
  const moment = (undone: ReadonlyArray<string>) => ({
    ...momentOf(new Date(2026, 11, 25, 15, 24), {
      routine: [],
      done: [],
      plan: null,
      lark: null,
      activity: null,
    }),
    undone: undone.map((title, i) => ({ id: `p${i + 1}`, title, why: "" })),
  });

  it("answers from the clock and the plan", () => {
    const now = moment(["Chọn 2 tester", "Xem ref"]);
    expect(answerNow("em ơi mấy giờ rồi", now)).toBe("Dạ, 15:24 ạ.");
    expect(answerNow("giờ anh làm gì trước", now)).toBe("Anh làm “Chọn 2 tester” trước ạ.");
    expect(answerNow("hôm nay anh còn việc gì", now)).toBe(
      "Anh còn 2 việc ạ. Chọn 2 tester. Xem ref.",
    );
    expect(answerNow("anh còn mấy việc chưa xong", now)).toContain("2 việc");
    expect(answerNow("alo alo", now)).toBe("Dạ, em nghe rõ ạ.");
  });

  it("leaves the rest to the assistant", () => {
    const now = moment([]);
    for (const words of [
      "giờ anh làm gì trước",
      "khung tiếp theo",
      "mấy giờ anh họp với khách",
      "giờ anh làm gì với con agent này",
      "việc đầu tiên là gọi khách",
      "mai anh có lịch gì",
    ])
      expect(answerNow(words, now)).toBeNull();
  });

  it("goes back to a site, and opens a page in the workspace", () => {
    expect(commandOf("về lại youtube")).toMatchObject({ do: "page", site: "YouTube" });
    expect(opens("mở news trong workspace")).toBe("workspace news");
    expect(opens("mở chatgpt trong workspace đi em")).toBe("workspace chatgpt");
    expect(commandOf("mở usage trong workspace")).toBeNull();
    expect(isWholeCommand("mấy giờ rồi")).toBe(true);
    expect(isWholeCommand("mở news trong workspace")).toBe(true);
    expect(verdictOf("rồi mở")).toBe("go");
  });
});
