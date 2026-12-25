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

export type Action =
  | { readonly do: "open"; readonly screen: Screen; readonly detail: string | null }
  | { readonly do: "search"; readonly query: string }
  | { readonly do: "done"; readonly id: string; readonly isDone: boolean }
  | { readonly do: "close" };

const COMMAND = /^[ \t]*\[(mở|tìm|xong|chưa xong|đóng)(?::[ \t]*(.+?))?\][ \t]*$/gimu;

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
const open = (screen: Screen, detail: string | null = null): Action => ({
  do: "open",
  screen,
  detail,
});
const NAMES: ReadonlyArray<readonly [RegExp, Action]> = [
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
export function commandOf(words: string): Action | null {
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
