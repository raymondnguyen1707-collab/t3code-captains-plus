/* oxlint-disable t3code/no-untranslated-copy -- This belongs to a personal fork and is Vietnamese by design. */
import type { LarkDay, Block, Plan } from "../companion/companion";
import { clockText, entriesOf, type Entry, lengthText, nowAndNext } from "../myday/myday.logic";

/** Everything the assistant can bring to the screen. */
export const SCREENS = {
  inbox: "Inbox",
  active: "Active",
  calendar: "Calendar",
  news: "News",
  brain: "Brain",
  observatory: "Agents",
  day: "Ngày của anh",
  usage: "Usage",
  settings: "Settings",
  thread: "thread",
  workspace: "Workspace",
} as const;
export type Screen = keyof typeof SCREENS;
export const SETTINGS_PAGES = [
  "appearance",
  "voice",
  "chat",
  "threads",
  "projects",
  "providers",
  "connections",
  "scheduled-tasks",
  "integrations",
  "keybindings",
  "storage",
  "general",
] as const;

export type ScreenAction =
  | { readonly do: "open"; readonly screen: Screen; readonly detail: string | null }
  | { readonly do: "search"; readonly query: string }
  | { readonly do: "done"; readonly id: string; readonly isDone: boolean }
  /** A web page, in the default browser of this Mac. */
  | {
      readonly do: "page";
      readonly site: string;
      readonly url: string;
      readonly query: string | null;
    }
  | { readonly do: "close" };
export type Action =
  | ScreenAction
  /** With the mouse and keyboard of this Mac. */
  | { readonly do: "hands"; readonly request: string };

const COMMAND = /^[ \t]*\[(mở|tìm|xong|chưa xong|đóng|máy|nhớ)(?::[ \t]*(.+?))?\][ \t]*$/gimu;

function actionOf(name: string, rest: string): Action | null {
  switch (name) {
    case "mở": {
      const [screen = "", ...detail] = rest.split(/\s+/);
      return Object.hasOwn(SCREENS, screen) && (screen !== "thread" || detail.length === 1)
        ? { do: "open", screen: screen as Screen, detail: detail.join(" ") || null }
        : null;
    }
    case "tìm":
      return rest === "" ? null : { do: "search", query: rest };
    case "đóng":
      return { do: "close" };
    case "máy":
      return rest === "" ? null : { do: "hands", request: rest };
    default:
      return rest === "" ? null : { do: "done", id: rest, isDone: name === "xong" };
  }
}

/** The commands an answer carries, each on its own line, such as `[mở: news ecom]`. */
export const actionsIn = (answer: string): ReadonlyArray<Action> =>
  [...answer.normalize("NFC").matchAll(COMMAND)].flatMap(
    ([, name, rest]) => actionOf(name!.toLowerCase(), rest?.trim() ?? "") ?? [],
  );
export const withoutCommands = (answer: string) =>
  answer
    .normalize("NFC")
    .replace(COMMAND, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

const plain = (words: string) =>
  words
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replaceAll("đ", "d")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

const LEAD =
  /^(em oi|nay em|oi|o|a|u|da|ok|okay|oke|thoi|dung roi|duoc roi|roi|em|giup anh|cho anh|anh muon|anh can|lam on|hay|mo|xem|doc|vao|bat|coi|qua|sang|chuyen sang|chuyen qua|trang|muc|phan|man hinh|tab|giao dien|ve lai|quay lai) (?=.)/;
const TAIL = / (cho anh|giup anh|di em|di|nhe|nha|voi|len|ra|em|xem|coi|ngay|luon|nao)$/;
const open = (screen: Screen, detail: string | null = null): ScreenAction => ({
  do: "open",
  screen,
  detail,
});
const NAMES: ReadonlyArray<readonly [RegExp, ScreenAction]> = [
  [/^(inbox|hop thu|viec can anh|can anh)$/, open("inbox")],
  [/^(active|active work|viec dang (chay|lam))$/, open("active")],
  [/^(calendar|lich|lich chay|lich( chay)? tu dong)$/, open("calendar")],
  [/^(news|new|niu|tin|tin tuc|tin moi)$/, open("news")],
  [/^(news|tin tuc|tin) (ve )?ai$/, open("news", "ai")],
  [/^(news|tin tuc|tin) (ve )?(ecommerce|ecom|e com|thuong mai dien tu)$/, open("news", "ecom")],
  [/^(brain|bo nao|obsidian|vault|ghi chu)$/, open("brain")],
  [/^(observatory|agent|agents|cac agent|doi agent|so do agent)$/, open("observatory")],
  [/^(ngay cua anh|hom nay|(lich|viec|ke hoach) (cua anh )?hom nay)$/, open("day", "today")],
  [/^(tap trung|sao nhang)$/, open("day", "focus")],
  [/^lich tuan$/, open("day", "routine")],
  [/^(tri nho|(tro ly )?(dang )?nho (nhung )?gi( ve anh)?)$/, open("day", "memory")],
  [/^(workspace|khong gian lam viec|nhieu panel)$/, open("workspace")],
  [/^(chat ?(gpt|g p t))$/, open("workspace", "chatgpt")],
  [/^(google )?notebook ?(lm|llm|l m|l l m)$/, open("workspace", "notebooklm")],
  [/^(x|x com|twitter)$/, open("workspace", "x")],
  [/^whats ?app$/, open("workspace", "whatsapp")],
  [/^(telegram|tele)$/, open("workspace", "telegram")],
  [/^(zalo|za lo)$/, open("workspace", "zalo")],
  [/^slack$/, open("workspace", "slack")],
  [/^(usage|chi phi|token)$/, open("usage")],
  [/^(settings|setting|cai dat)$/, open("settings")],
  [/^cai dat (voice|giong noi|micro)$/, open("settings", "voice")],
  // "Tắt đi" is also written down as "tắt đầy".
  [/^(dong|tat|thoat)( lai| day)?$/, { do: "close" }],
  // A screen of this window has nothing to close: leaving it is going back to the first one.
  [
    /^(dong|tat|thoat) (workspace|brain|bo nao|news|tin tuc|observatory|usage|settings?|cai dat)$/,
    open("inbox"),
  ],
];

interface Site {
  readonly name: RegExp;
  readonly site: string;
  readonly url: string;
}
const SITES: ReadonlyArray<Site> = [
  { name: /^you ?tube$/, site: "YouTube", url: "https://www.youtube.com/" },
  {
    name: /^(facebook|fb)$/,
    site: "Facebook",
    url: "https://www.facebook.com/",
  },
  { name: /^tik ?tok$/, site: "TikTok", url: "https://www.tiktok.com/" },
  {
    name: /^instagram$/,
    site: "Instagram",
    url: "https://www.instagram.com/",
  },
  { name: /^netflix$/, site: "Netflix", url: "https://www.netflix.com/" },
  { name: /^google$/, site: "Google", url: "https://www.google.com/" },
  { name: /^g ?mail$/, site: "Gmail", url: "https://mail.google.com/" },
  { name: /^google flow$/, site: "Google Flow", url: "https://labs.google/fx/tools/flow" },
  { name: /^linear$/, site: "Linear", url: "https://linear.app/" },
  { name: /^git ?hub$/, site: "GitHub", url: "https://github.com/" },
  { name: /^(google )?drive$/, site: "Google Drive", url: "https://drive.google.com/" },
  { name: /^(google )?docs$/, site: "Google Docs", url: "https://docs.google.com/document/" },
  {
    name: /^(google )?sheets?$/,
    site: "Google Sheets",
    url: "https://docs.google.com/spreadsheets/",
  },
  { name: /^(google maps?|maps)$/, site: "Google Maps", url: "https://www.google.com/maps" },
  { name: /^google (dich|translate)$/, site: "Google Dịch", url: "https://translate.google.com/" },
];
const pageOf = ({ site, url }: Omit<Site, "name">): ScreenAction => ({
  do: "page",
  site,
  url,
  query: null,
});
/** A site said alone may be the answer to a question, so it needs one of these before it. */
const OPENS = /(^| )(mo|vao|bat|xem|qua|sang|coi|ve lai|quay lai) /;

const SEARCHES = [
  /^(?:tìm kiếm|tìm|search) (?<query>.+) (?:trên|ở|bằng) (?<where>you ?tube|google|mạng|web)$/u,
  /^(?:mở|vào|lên) (?<where>you ?tube|google) (?:rồi |và )?(?:tìm kiếm|tìm|search) (?<query>.+)$/u,
];
/** "Tìm nhạc trẻ trên YouTube". Null when more work follows the search. */
function searchOf(words: string): ScreenAction | null {
  const said = withoutTail(bare(words));
  for (const shape of SEARCHES) {
    const { query, where } = shape.exec(said)?.groups ?? {};
    if (!query || !where) continue;
    if (/ (rồi|xong|sau đó) /u.test(` ${query} `)) return null;
    const isVideo = where.startsWith("you");
    return {
      do: "page",
      site: isVideo ? "YouTube" : "Google",
      url: `${isVideo ? "https://www.youtube.com/results?search_query=" : "https://www.google.com/search?q="}${encodeURIComponent(query)}`,
      query,
    };
  }
  return null;
}

/** The default browser by name. Speech to text writes "ego lite" as "ego live", "ego light"… */
const BROWSER = String.raw`(?:trình duyệt )?ego(?: \p{L}+)?|trình duyệt`;
const ON_BROWSER = new RegExp(`^(.+) (?:trên|bằng|ở|trong) (?:${BROWSER})$`, "u");
const BROWSER_FIRST = new RegExp(
  `^(?:mở|vào) (?:${BROWSER}) (?:rồi |và |để )?(?:mở|vào|lên) (.+)$`,
  "u",
);
/** "Mở YouTube trên ego lite" without the browser, or null when he named none. */
function withoutBrowser(words: string): string | null {
  const said = withoutTail(bare(words));
  const site = BROWSER_FIRST.exec(said)?.[1];
  return site ? `mở ${site}` : (ON_BROWSER.exec(said)?.[1] ?? null);
}

/** The page the assistant asks the mouse to open, when opening it is all there is to do. */
export function pageByHand(request: string): ScreenAction | null {
  const found = commandOf(request.normalize("NFC").replace(/[,.;]? xong khi .*$/su, ""));
  return found?.do === "page" ? found : null;
}

/** "Lâu thế nhỉ" while work is on: he waits for it, and asks for nothing new. */
export const isImpatient = (words: string) =>
  /^((em|em oi|sao|oi|troi|ma|gi ma) )*(lau (the|vay|qua|ghe)|nhanh len|nhanh di|xong chua|duoc chua)( (nhi|nho|em|the|vay|a|ha|roi|di|nha|nhe))*$/.test(
    plain(words),
  );

/**
 * A plain request to open something, understood without the assistant so that it opens at once.
 * Only whole sentences count. "Mở news rồi tóm tắt" is null and goes to the assistant.
 */
export function commandOf(words: string): ScreenAction | null {
  // The assistant teaches a page by its address.
  const url = /^\s*mở (https:\/\/\S+)\s*$/iu.exec(words.normalize("NFC"))?.[1];
  if (url && URL.canParse(url)) return pageOf({ site: new URL(url).hostname, url });
  const search =
    /^\s*tìm\s+(?:note\s+|ghi chú\s+)?(.+?)\s+trong\s+(?:brain|bộ não|vault)[\s.!]*$/iu.exec(
      words.normalize("NFC"),
    );
  if (search) return { do: "search", query: search[1]! };
  const page = searchOf(words);
  if (page) return page;
  const inBrowser = withoutBrowser(words);
  if (inBrowser !== null) {
    const found = commandOf(inBrowser);
    return found?.do === "page" ? found : null;
  }
  const inWorkspace = / (?:trong|o) workspace$/;
  const said = plain(withoutTail(bare(words)));
  if (inWorkspace.test(said)) {
    const found = commandOf(said.replace(inWorkspace, ""));
    if (found?.do !== "open") return null;
    if (found.screen === "workspace") return found;
    return ["news", "brain", "calendar", "observatory"].includes(found.screen)
      ? open("workspace", found.screen)
      : null;
  }
  let rest = plain(words);
  const isOpening = OPENS.test(rest);
  for (;;) {
    // Tried at every step, because "của anh" and "cài đặt" also hold words that are peeled off.
    const found = NAMES.find(([name]) => name.test(rest));
    if (found) return found[1];
    const site = isOpening && SITES.find(({ name }) => name.test(rest));
    if (site) return pageOf(site);
    const shorter = LEAD.test(rest) ? rest.replace(LEAD, "") : rest.replace(TAIL, "");
    if (shorter === rest) return null;
    rest = shorter;
  }
}

/** What he may want done before he was asked, is private, or is known to the assistant only. */
const ASK_FIRST =
  /(^| )(gửi|nhắn|đăng|đăng ký|đăng nhập|xóa|xoá|mua|bán|đặt|thanh toán|chuyển khoản|chuyển tiền|trả tiền|hủy|huỷ|mời|duyệt|xuất bản|cài|cài đặt|gỡ|quyền|mật khẩu|quảng cáo|ads|publish|submit|merge|push|deploy|delete|send|post|buy|pay|lark|zalo|telegram|whatsapp|slack|messenger|mail|email|gmail|outlook|thread|agent|ticket|linear|terminal)(?= |$)/u;
/** Opened by this window itself, or the assistant's to read. */
const NOT_BY_HAND = /(^| )(youtube|facebook|tiktok|instagram|netflix|brain|note)(?= |$)/u;
/** "Trình duyệt" is a browser, and "duyệt" alone is to approve. */
const asksFirst = (said: string) => ASK_FIRST.test(said.replaceAll("trình duyệt", "browser"));
const LEAD_IN =
  /^(em ơi|này em|ơi|ờ|ok|okay|oke|thôi|đúng rồi|được rồi|em|giúp anh|cho anh|anh muốn|anh cần|làm ơn|hãy|rồi|dạ|ừ|à) (?=.)/u;
/** "Xem dạng danh sách", "ẩn thanh bên", "lưu": names of controls, said whole. */
const VIEW =
  /^(?:(?:(?:xem|chọn|đổi sang|chuyển sang|để|hiện) )?(?:theo |ở )?dạng (?:danh sách|biểu tượng|cột|thư viện)|(?:ẩn|hiện) thanh bên|phóng to|thu nhỏ|(?:xem |về )?kích thước thật|lưu(?: lại)?|hoàn tác|sao chép|dán|chọn (?:tất cả|hết))$/u;
/** "Mở clip đầu tiên": which one it is can only be seen on the screen. */
const NTH =
  /^(mở|chọn|xem|bật|bấm|vào) (cái )?(clip|video|link|kết quả|ảnh|hình|nút|bài|trang|tab)( .+)? (đầu tiên|đầu|cuối cùng|cuối|thứ \p{L}+|số \p{N}+)$/u;
/** "Đóng tab", "tải lại trang", "quay lại trang trước": the browser in front, said whole. */
const BROWSING =
  /^(?:(?:đóng|tắt|mở) (?:cái )?tab(?: (?:này|đó|mới))?|(?:đóng|tắt|thoát) (?:cái )?trình duyệt(?: (?:này|đó))?|tải lại(?: trang)?(?: này)?|làm mới trang(?: này)?|(?:quay lại|trở lại|về) trang trước|(?:lên đầu|xuống cuối) trang)$/u;
/** On a page just opened, "tìm một nghiên cứu cụ thể" is a search there. */
const SEARCH_THERE = /^tìm (?!hiểu |note |ghi chú )(?=.)/u;
const BY_HAND = [
  // "Bấm nút Lọc", "cuộn xuống", "gõ xin chào vào ô tìm kiếm"
  /^(bấm|nhấn|click|nhấp|kích|cuộn|kéo|gõ|điền|bôi đen|phóng to|thu nhỏ|chuyển sang tab|đóng tab|mở tab) ?(?=.)/u,
  /^(mở|vào|qua|sang|dùng) (safari|chrome|google|trang web|website|web|finder|textedit|numbers|pages|keynote|preview|excel|word|máy tính)( |$)/u,
  /^tìm .+ (trên|bằng|ở) (google|safari|chrome|mạng|web)$/u,
  // "Trên màn hình đang có gì", "đọc màn hình giúp anh"
  /^(trên |nhìn |xem |đọc |coi )(cái )?màn hình( |$)/u,
  // "Trong Numbers thêm một dòng"
  /^(trong|trên|ở) .+ (bấm|nhấn|click|chọn|gõ|điền|nhập|viết|tạo|mở|đóng|cuộn|kéo|thêm|sửa|đổi|lưu)( |$)/u,
  /^(tăng|giảm|tắt|bật|mở) (âm lượng|tiếng|loa|độ sáng)( |$)/u,
  /^(phát|bật|tắt|tạm dừng|dừng|chuyển) (nhạc|bài|video)( |$)/u,
  /^chụp (ảnh )?màn hình( |$)/u,
];
/** "Mở Notion rồi tạo trang mới". What is read and thought about is the assistant's. */
const THEN = /^(?:mở|bật|vào) (.+?) (?:rồi|và|để|xong|sau đó) (?!tóm tắt|phân tích|so sánh|dịch)/u;
const opensThenActs = (said: string) => {
  const first = THEN.exec(said)?.[1];
  return first !== undefined && commandOf(`mở ${first}`)?.do !== "open";
};
const CORRECTION = /^(không phải|ý anh là|nhầm rồi|sai rồi|chọn|đổi sang|đổi thành)( |$)/u;
const TAIL_OFF = / (cho anh|giúp anh|giúp anh với|đi em|đi|nhé|nha|với|em|ngay|luôn|lên|ra|ạ)$/u;
const LONGEST_BY_HAND = 25;

const bare = (words: string) => {
  let rest = words
    .toLowerCase()
    .normalize("NFC")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
  while (LEAD_IN.test(rest)) rest = rest.replace(LEAD_IN, "");
  return rest;
};

const withoutTail = (said: string) => {
  let rest = said;
  while (TAIL_OFF.test(rest)) rest = rest.replace(TAIL_OFF, "");
  return rest;
};

/**
 * Whether his words are plainly a job for the mouse and keyboard, which then starts without a turn
 * of the assistant. A doubtful one is not: the assistant reads it and can still write `[máy: …]`.
 */
export function isForHands(words: string, isWorking = false, isOnPage = false): boolean {
  const said = bare(words);
  if (asksFirst(said) || NOT_BY_HAND.test(said) || said.split(" ").length > LONGEST_BY_HAND)
    return false;
  return (
    BY_HAND.some((shape) => shape.test(said)) ||
    opensThenActs(said) ||
    NTH.test(withoutTail(said)) ||
    VIEW.test(withoutTail(said)) ||
    BROWSING.test(withoutTail(said)) ||
    (isOnPage && SEARCH_THERE.test(said) && !asksToKnow(words)) ||
    (isWorking && CORRECTION.test(said))
  );
}

/** Whether he wants to be told something, not only to have it done. */
export const asksToKnow = (words: string) =>
  /(^| )(gì|nào|bao nhiêu|mấy|đâu|chưa|không|cho anh biết|đọc)( |$)/u.test(bare(words));

/** He calls the assistant by its name, or says who it is for. */
const CALLS_HER =
  /^((ờ|ok|okay|oke|này|à|rồi|thôi) )*(em ơi|này em|trợ lý|a ?lo|(giúp|cho) anh|anh (muốn|cần|nhờ|hỏi)|làm ơn|hãy)( |$)/u;
/** How a request starts. "Em dùng con này" tells somebody about it, so "em" only goes before a few. */
const REQUEST =
  /^((ờ|ừ|à|ok|okay|oke|rồi|thôi|được rồi|đúng rồi|cứ|giờ) )*((em )?(mở|đóng|tắt|bật|tìm|tạo|xem|đọc|gửi|viết|kiểm tra|tóm tắt)|vào|sang|qua|chuyển|về lại|quay lại|trở lại|thoát|dừng|chạy|làm|dùng|đổi|sửa|thêm|bớt|xóa|xoá|bỏ|lưu|ghi|note|nhớ|quên|nhắc|nhắn|gọi|trả lời|duyệt|đăng|đặt|hủy|huỷ|mua|tăng|giảm|bấm|nhấn|click|chọn|gõ|điền|nhập|dán|sao chép|copy|cuộn|kéo|phóng|thu nhỏ|chụp|phát|tải|dịch|tính|so sánh|phân tích|liệt kê|lập|lên|kể|giải thích|giao|thử|hỏi|tra|coi|lấy|đưa|bỏ qua)( |$)/u;
const QUESTION =
  /(^(tại sao|vì sao|sao|bao giờ|khi nào|mấy|có phải) .+|(^| )(gì|nào|ai|đâu|sao|mấy|bao nhiêu|bao lâu|bao giờ|khi nào|mấy giờ|thế nào|chưa|không))( (rồi|vậy|thế|nhỉ|ạ|em|hả|đấy|ta))*$/u;
/** Words he never uses to the assistant: somebody else is talking, or is talked to. */
const TO_OTHERS = /(^| )(mày|tao|thằng|quý vị|mọi người|các bạn|chị|con (này|kia|nào|đó))( |$)/u;

/**
 * Whether spoken words are for the assistant and not talk in the room. While it works only a request
 * or its name counts, because what gets through stops that work.
 */
export function isForHer(words: string, isBusy: boolean, lastAnswer: string | null): boolean {
  const said = words
    .toLowerCase()
    .normalize("NFC")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
  if (CALLS_HER.test(said) || REQUEST.test(said) || CORRECTION.test(said)) return true;
  if (commandOf(words) !== null || heardAs(words) !== null) return true;
  if (isBusy) return isForHands(words, true);
  return (
    /\?\s*$/.test(lastAnswer ?? "") ||
    askedNow(words) !== null ||
    (QUESTION.test(said) && !TO_OTHERS.test(said))
  );
}

/** The name in "mở Safari giúp anh", which may be an app on this Mac, or null. */
export function appNamed(words: string): string | null {
  return nameIn(
    /^(?:mở|bật|vào|(?:chuyển )?(?:sang|qua))(?: (?:app|ứng dụng|phần mềm))? (.+)$/u,
    words,
  );
}

/** What he calls an app whose file has another name. */
const CALLED = new Map([
  ["lark", "larksuite"],
  ["máy tính", "calculator"],
  ["cài đặt máy", "system settings"],
  ["ảnh", "photos"],
]);

function nameIn(shape: RegExp, words: string): string | null {
  const name = shape.exec(withoutTail(bare(words)))?.[1];
  return name && name.split(" ").length <= 4 && !/ (rồi|và|để) /u.test(name)
    ? (CALLED.get(name) ?? name)
    : null;
}

/** The name in "ok đóng Safari đi", or null. Closing a terminal ends what runs in it: the assistant asks. */
export function appToQuit(words: string): string | null {
  const name = nameIn(/^(?:đóng|tắt|thoát)(?: (?:app|ứng dụng|phần mềm))? (.+)$/u, words);
  return name && !/terminal|iterm|ghostty|warp/u.test(name) ? name : null;
}

/** "Đóng trình duyệt" names no app: which browser he means depends on what was opened. */
export const isAnyBrowser = (name: string) =>
  /^(?:cái )?(?:trình duyệt|browser)(?: (?:này|đó))?$/u.test(name);

/**
 * What the speech model wrote when he said a name he uses, seen in his own recordings. Most are real
 * words, so they are only read this way as the whole name after a verb that opens or closes.
 */
const MISHEARD: ReadonlyArray<readonly [name: string, written: RegExp]> = [
  ["safari", /^[sx] ?[aeo] ?(?:ph|f|v) ?[ae] ?r+ ?(?:ar)?[iy]$/],
  ["trình duyệt", /^(?:trinh (?:diet|duyec|duyet|tich)|trieu (?:tap|tich)|(?:chieu|du) tich)$/],
  ["ego lite", /^(?:ego|eagle) (?:lite|life|live|light)$/],
  ["notes", /^not$/],
];
/** "Mở safari" for "ờ, mở sé váry", or null when nothing he uses sounds like it. */
export function heardAs(words: string): string | null {
  const said = withoutTail(bare(words));
  const [, verb, name] =
    /^(mở|ở|bật|vào|đóng|tắt|tác|tắc|thoát)(?: (?:app|ứng dụng|phần mềm))? (.+)$/u.exec(said) ?? [];
  if (!verb || !name) return null;
  const written = plain(name).replace(/^trinh (?:diet|duyec|duyet) (?=.)/, "");
  const meant = MISHEARD.find(([, shape]) => shape.test(written))?.[0];
  if (meant === undefined) return null;
  const command = `${/^(?:mở|ở|bật|vào)$/u.test(verb) ? "mở" : "đóng"} ${meant}`;
  return command === said ? null : command;
}

/** A sentence the assistant once had to work out, and the plain command it stood for. */
export interface Lesson {
  readonly said: string;
  readonly command: string;
}
/** His words without what changes from one time to the next, so "ok mở nhạc đi em" is "mở nhạc". */
export const lessonKey = (words: string) => withoutTail(bare(words));

/** Points at something only the moment tells, so the same words mean another thing next time. */
const OF_THE_MOMENT =
  /(^| )(này|kia|đó|đấy|ấy|nó|khác|tiếp|nữa|nãy|vừa|hôm nay|hôm qua|ngày mai)(?= |$)/u;
/** Making a picture or a video uses up credits, and the assistant says so in what it hands over. */
const COSTS =
  /(^|[^\p{L}])(credits?|tín dụng|tốn|mất phí|trả phí|tính phí|(tạo|làm|dựng|gen|generate|render) (\p{L}+ )?(video|clip|ảnh|hình|nhạc|image))(?![\p{L}])/iu;
/** OpenDive knows money by its words, and "phí" in its question makes it always ask him. */
export const withCostAsked = (request: string) =>
  COSTS.test(request)
    ? `${request} (việc này tính phí: trước khi bấm nút tạo phải hỏi "Việc này tính phí, bấm tạo nhé?", được đồng ý mới bấm)`
    : request;
const MEMO = /^[ \t]*\[nhớ:[ \t]*(.+?)\][ \t]*$/imu;

/**
 * What to remember from an answer with `[nhớ: mở Safari]` in it. The assistant proposes; words that
 * need his yes, that ask, or that point at the moment are never kept, whatever it wrote.
 */
export function lessonIn(words: string, answer: string): Lesson | null {
  const command = MEMO.exec(answer.normalize("NFC"))?.[1]?.trim();
  const said = lessonKey(words);
  if (!command || !said.includes(" ") || COSTS.test(said) || COSTS.test(answer.normalize("NFC")))
    return null;
  const isUnfit = [said, bare(command)].some(
    (text) =>
      asksFirst(text) ||
      OF_THE_MOMENT.test(text) ||
      asksToKnow(text) ||
      text.split(" ").length > LONGEST_BY_HAND,
  );
  return isUnfit ? null : { said, command };
}

/** "Không phải", "sai rồi": what was just done from memory was not what he meant. */
export const isWrong = (words: string) => /^(không phải|ý anh là|nhầm|sai)( |$)/u.test(bare(words));
/** "Quên câu đó đi". */
export const isToForget = (words: string) =>
  /^quên (cái )?(câu|lệnh)( (đó|này|ấy|vừa rồi|vừa nãy|hồi nãy))?$/u.test(lessonKey(words));

const KNOWN_APP =
  /^(safari|chrome|google chrome|finder|textedit|numbers|pages|keynote|excel|word|trình duyệt|ego|ego lite|ego browser|notes)$/u;
/**
 * Whether the words are a whole command already, so that a short pause ends his turn. "Đóng" alone
 * is not: the name of an app may follow.
 */
export function isWholeCommand(words: string): boolean {
  const meant = heardAs(words);
  if (meant !== null) return isWholeCommand(meant);
  const said = plain(bare(words));
  if (askedNow(words) !== null) return true;
  if (!/^(mo|vao|xem|doc|bat|dong|tat|thoat|tim|chon|ve lai|quay lai) /.test(said)) return false;
  return (
    commandOf(words) !== null ||
    NTH.test(withoutTail(bare(words))) ||
    BROWSING.test(withoutTail(bare(words))) ||
    [appNamed(words), appToQuit(words)].some((name) => name !== null && KNOWN_APP.test(name))
  );
}

/** What was done on the Mac without the assistant, so that its next answer knows. One line, no command. */
export const handsNote = (request: string, result: string) =>
  `[vừa làm trên máy: ${`${request} → ${result}`
    .replace(/[[\]\s]+/gu, " ")
    .trim()
    .slice(0, 500)}]`;

/**
 * "Thôi" after the assistant asked whether he needs anything else. It ends the talk here, without
 * a turn of the assistant. After any other question "thôi" is an answer the assistant must get.
 */
export const isGoodbye = (words: string, lastAnswer: string | null) =>
  /(^| )gi (nua|them)( [a-z]+){0,3}$/.test(plain(lastAnswer ?? "")) &&
  /^(da )?(thoi|khong|khong can|khong co gi|the thoi|vay thoi|du roi|het roi|xong roi|ok|okay|cam on|khong cam on)( (em|nhe|nha|roi|dau|cam on))*$/.test(
    plain(words),
  );

/** What is going on in his day now. */
export interface Moment {
  readonly minute: number;
  readonly block: Entry | null;
  readonly next: Entry | null;
  readonly undone: Plan["priorities"];
  readonly distractedSeconds: number;
  readonly streakSeconds: number;
}
export function momentOf(
  now: Date,
  day: {
    readonly routine: ReadonlyArray<Block>;
    readonly done: ReadonlyArray<string>;
    readonly plan: Plan | null;
    readonly lark: LarkDay | null;
    readonly activity: {
      readonly totals: Readonly<Record<string, number>>;
      readonly streakSeconds: number;
    } | null;
  },
): Moment {
  const minute = now.getHours() * 60 + now.getMinutes();
  const entries = nowAndNext(entriesOf(now, day.routine, day.lark?.events ?? []), minute);
  return {
    minute,
    block: entries.now,
    next: entries.next,
    undone: (day.plan?.priorities ?? []).filter(({ id }) => !day.done.includes(id)),
    distractedSeconds: day.activity?.totals["distraction"] ?? 0,
    streakSeconds: day.activity?.streakSeconds ?? 0,
  };
}

const waiting = ({ undone }: Moment) =>
  undone[0] ? ` Việc “${undone[0].title}” vẫn chưa xong.` : "";

export const afterDistraction = (site: string, minutes: number, moment: Moment) =>
  `Anh vừa ở ${site} ${lengthText(minutes)}${moment.block ? `, trong khung ${moment.block.title}` : ""}.${waiting(moment)} ${moment.undone[0] ? "Mình làm việc đó ngay được không ạ?" : "Giờ anh làm gì trước ạ?"}`;

const QUESTIONS = [
  ["hello", /^(a ?lo|em( co)? nghe( anh)?( noi)?( ro)? khong)( a ?lo)*$/],
  ["time", /^((bay )?gio (la )?)?may gio$/],
  ["first", /^(bay )?gio (anh )?(nen |can |phai )?lam (viec )?gi( truoc| tiep| tiep theo)?$/],
  ["first", /^viec (dau tien|tiep theo)( can lam)?( hom nay)?( la)?( viec)? gi$/],
  [
    "left",
    /^(hom nay )?(anh )?con (may viec|(nhung )?viec (gi|nao))( chua (xong|lam))?( hom nay)?$/,
  ],
  ["next", /^(khung|lich|cuoc hop) (tiep theo|ke tiep|sap toi)( la)?( gi| luc may gio)?$/],
] as const;
/** The question his words ask when the clock or the plan of today answers it, or null. */
function askedNow(words: string): (typeof QUESTIONS)[number][0] | null {
  const said = plain(words)
    .replace(/^((em oi|oi|em|o|a|u|da|ok|thi|cho anh hoi|roi) )+(?=.)/, "")
    .replace(/( roi| vay| the| nhi| em| a| ha)+$/, "");
  return QUESTIONS.find(([, shape]) => shape.test(said))?.[0] ?? null;
}

/** An answer read off the clock and the plan of today, without the assistant. */
export function answerNow(words: string, moment: Moment): string | null {
  const { block, minute, next, undone } = moment;
  switch (askedNow(words)) {
    case "hello":
      return "Dạ, em nghe rõ ạ.";
    case "time":
      return `Dạ, ${clockText(minute)} ạ.`;
    case "first":
      return undone[0]
        ? `Anh làm “${undone[0].title}” trước ạ.${block ? ` Đang khung ${block.title}, còn ${lengthText(block.to - minute)}.` : ""}`
        : null;
    case "left":
      return undone.length > 0
        ? `Anh còn ${undone.length} việc ạ. ${undone.map(({ title }) => `${title}.`).join(" ")}`
        : null;
    case "next":
      return next ? `Tiếp theo là ${next.title}, lúc ${clockText(next.from)} ạ.` : null;
    default:
      return null;
  }
}

/** What the assistant needs in order to help, or to argue. It never has to ask for it. */
export function contextOf(moment: Moment, place: string, openNote: string | null): string {
  const { block, minute, undone, distractedSeconds, streakSeconds } = moment;
  const facts = [
    clockText(minute),
    block ? `khung ${block.title} (${block.kind}) tới ${clockText(block.to)}` : "ngoài khung lịch",
    undone.length > 0
      ? `chưa xong: ${undone.map(({ id, title }) => `${id} ${title}`).join("; ")}`
      : null,
    distractedSeconds >= 60
      ? `sao nhãng hôm nay ${lengthText(Math.round(distractedSeconds / 60))}, đang liền ${lengthText(Math.round(streakSeconds / 60))}`
      : null,
  ].filter((fact) => fact !== null);
  return [
    `[lúc này: ${facts.join(", ")}]`,
    `[màn hình: ${place}]`,
    ...(openNote === null ? [] : [`[đang mở: ${openNote}]`]),
  ].join("\n");
}
