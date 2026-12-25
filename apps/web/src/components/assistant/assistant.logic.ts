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
  | { readonly do: "close" };
export type Action =
  | ScreenAction
  /** With the mouse and keyboard of this Mac. */
  | { readonly do: "hands"; readonly request: string };

const COMMAND = /^[ \t]*\[(mở|tìm|xong|chưa xong|đóng|máy)(?::[ \t]*(.+?))?\][ \t]*$/gimu;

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
  /^(em oi|nay em|oi|em|giup anh|cho anh|anh muon|anh can|lam on|hay|mo|xem|doc|vao|bat|coi|qua|sang|chuyen sang|chuyen qua|trang|muc|phan|man hinh|tab|giao dien) (?=.)/;
const TAIL = / (cho anh|giup anh|di em|di|nhe|nha|voi|len|ra|em|xem|coi|ngay|luon|nao)$/;
const open = (screen: Screen, detail: string | null = null): ScreenAction => ({
  do: "open",
  screen,
  detail,
});
const NAMES: ReadonlyArray<readonly [RegExp, ScreenAction]> = [
  [/^(inbox|hop thu|viec can anh|can anh)$/, open("inbox")],
  [/^(active|active work|viec dang (chay|lam))$/, open("active")],
  [/^(calendar|lich|lich chay|lich tu dong)$/, open("calendar")],
  [/^(news|new|niu|tin|tin tuc|tin moi)$/, open("news")],
  [/^(news|tin tuc|tin) (ve )?ai$/, open("news", "ai")],
  [/^(news|tin tuc|tin) (ve )?(ecommerce|ecom|e com|thuong mai dien tu)$/, open("news", "ecom")],
  [/^(brain|bo nao|obsidian|vault|ghi chu)$/, open("brain")],
  [/^(observatory|agent|agents|cac agent|doi agent|so do agent)$/, open("observatory")],
  [/^(ngay cua anh|hom nay|(lich|viec|ke hoach) (cua anh )?hom nay)$/, open("day", "today")],
  [/^(tap trung|sao nhang)$/, open("day", "focus")],
  [/^lich tuan$/, open("day", "routine")],
  [/^(workspace|khong gian lam viec|nhieu panel)$/, open("workspace")],
  [/^(chat ?(gpt|g p t))$/, open("workspace", "chatgpt")],
  [/^(google )?notebook ?(lm|llm|l m|l l m)$/, open("workspace", "notebooklm")],
  [/^(x|x com|twitter)$/, open("workspace", "x")],
  [/^(usage|chi phi|token)$/, open("usage")],
  [/^(settings|setting|cai dat)$/, open("settings")],
  [/^cai dat (voice|giong noi|micro)$/, open("settings", "voice")],
  [/^(dong|tat|thoat)( lai)?$/, { do: "close" }],
];

/**
 * A plain request to open something, understood without the assistant so that it opens at once.
 * Only whole sentences count. "Mở news rồi tóm tắt" is null and goes to the assistant.
 */
export function commandOf(words: string): ScreenAction | null {
  const search =
    /^\s*tìm\s+(?:note\s+|ghi chú\s+)?(.+?)\s+trong\s+(?:brain|bộ não|vault)[\s.!]*$/iu.exec(
      words.normalize("NFC"),
    );
  if (search) return { do: "search", query: search[1]! };
  let rest = plain(words);
  for (;;) {
    // Tried at every step, because "của anh" and "cài đặt" also hold words that are peeled off.
    const found = NAMES.find(([name]) => name.test(rest));
    if (found) return found[1];
    const shorter = LEAD.test(rest) ? rest.replace(LEAD, "") : rest.replace(TAIL, "");
    if (shorter === rest) return null;
    rest = shorter;
  }
}

/** What he may want done before he was asked, is private, is known to the assistant only, or distracts. */
const NOT_BY_HAND =
  /(^| )(gửi|nhắn|đăng|đăng ký|đăng nhập|xóa|xoá|mua|bán|đặt|thanh toán|chuyển khoản|chuyển tiền|trả tiền|hủy|huỷ|mời|duyệt|xuất bản|cài|cài đặt|gỡ|quyền|mật khẩu|quảng cáo|ads|publish|submit|merge|push|deploy|delete|send|post|buy|pay|lark|zalo|telegram|whatsapp|slack|messenger|mail|email|gmail|outlook|youtube|facebook|tiktok|instagram|netflix|thread|agent|brain|note|ticket|linear|terminal)(?= |$)/u;
const LEAD_IN = /^(em ơi|này em|ơi|em|giúp anh|cho anh|anh muốn|anh cần|làm ơn|hãy|rồi|dạ|ừ|à) (?=.)/u;
const BY_HAND = [
  // "Bấm nút Lọc", "cuộn xuống", "gõ xin chào vào ô tìm kiếm"
  /^(bấm|nhấn|click|nhấp|kích|cuộn|kéo|gõ|điền|bôi đen|phóng to|thu nhỏ|chuyển sang tab|đóng tab|mở tab) ?(?=.)/u,
  /^(mở|vào|qua|sang|dùng) (safari|chrome|google|trang web|website|web|finder|textedit|numbers|pages|keynote|preview|excel|word|máy tính)( |$)/u,
  /^tìm .+ (trên|bằng|ở) (google|safari|chrome|mạng|web)$/u,
  // "Trên màn hình đang có gì", "đọc màn hình giúp anh"
  /^(trên |nhìn |xem |đọc |coi )(cái )?màn hình( |$)/u,
];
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

/**
 * Whether his words are plainly a job for the mouse and keyboard, which then starts without a turn
 * of the assistant. A doubtful one is not: the assistant reads it and can still write `[máy: …]`.
 */
export function isForHands(words: string, isWorking = false): boolean {
  const said = bare(words);
  if (NOT_BY_HAND.test(said) || said.split(" ").length > LONGEST_BY_HAND) return false;
  return BY_HAND.some((shape) => shape.test(said)) || (isWorking && CORRECTION.test(said));
}

/** The name in "mở Safari giúp anh", which may be an app on this Mac, or null. */
export function appNamed(words: string): string | null {
  let rest = /^(?:mở|bật)(?: (?:app|ứng dụng|phần mềm))? (.+)$/u.exec(bare(words))?.[1];
  while (rest && TAIL_OFF.test(rest)) rest = rest.replace(TAIL_OFF, "");
  return rest && rest.split(" ").length <= 4 ? rest : null;
}

/** What was done on the Mac without the assistant, so that its next answer knows. One line, no command. */
export const handsNote = (request: string, result: string) =>
  `[vừa làm trên máy: ${`${request} → ${result}`.replace(/[[\]\s]+/gu, " ").trim().slice(0, 500)}]`;

/** The user's answer to an objection, or null when they said something else. */
export function verdictOf(words: string): "go" | "stay" | null {
  const said = plain(words).replace(/( em| anh| nhe| nha| luon)+$/, "");
  if (/^(van|cu) (mo|muon|xem|doc)|^(mo( di)?|u|uh|um|co|ok|okay|duoc|dung|dung roi)$/.test(said))
    return "go";
  return /^(thoi|khong|khong can|khong mo|de sau|(quay lai )?(lam viec|vao viec|viec)( truoc)?( da)?|quay lai)$/.test(
    said,
  )
    ? "stay"
    : null;
}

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
  return {
    minute,
    block: nowAndNext(entriesOf(now, day.routine, day.lark?.events ?? []), minute).now,
    undone: (day.plan?.priorities ?? []).filter(({ id }) => !day.done.includes(id)),
    distractedSeconds: day.activity?.totals["distraction"] ?? 0,
    streakSeconds: day.activity?.streakSeconds ?? 0,
  };
}

const REST: ReadonlyArray<Entry["kind"]> = ["break", "personal", "learn"];
const LONG_STREAK_SECONDS = 15 * 60;
const waiting = ({ undone }: Moment) =>
  undone[0] ? ` Việc “${undone[0].title}” vẫn chưa xong.` : "";

/** A reason not to do it now, said once. News is the one screen here that pulls him off work. */
export function objectionTo(action: Action, moment: Moment): string | null {
  const { block, minute, streakSeconds } = moment;
  if (action.do !== "open" || action.screen !== "news" || !block) return null;
  if (block.kind === "focus")
    return `Khoan đã anh. Đang khung ${block.title}, còn ${lengthText(block.to - minute)}.${waiting(moment)} Anh vẫn muốn đọc tin, hay làm việc trước ạ?`;
  if (streakSeconds >= LONG_STREAK_SECONDS && !REST.includes(block.kind))
    return `Khoan đã anh. Anh vừa lướt ${lengthText(Math.round(streakSeconds / 60))} liền rồi.${waiting(moment)} Anh vẫn muốn đọc tin, hay làm việc trước ạ?`;
  return null;
}

export const afterDistraction = (site: string, minutes: number, moment: Moment) =>
  `Anh vừa ở ${site} ${lengthText(minutes)}${moment.block ? `, trong khung ${moment.block.title}` : ""}.${waiting(moment)} ${moment.undone[0] ? "Mình làm việc đó ngay được không ạ?" : "Giờ anh làm gì trước ạ?"}`;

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
