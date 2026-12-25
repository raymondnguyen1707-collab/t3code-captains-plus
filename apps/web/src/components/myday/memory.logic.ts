/* oxlint-disable t3code/no-untranslated-copy -- This belongs to a personal fork and is Vietnamese by design. */
import type { Layer, RecordItem, Skill, SkillVersion, Step, Watching } from "../companion/memory";

export const LAYERS: ReadonlyArray<{ readonly value: Layer; readonly label: string }> = [
  { value: "preference", label: "Sở thích" },
  { value: "decision", label: "Quyết định" },
  { value: "workflow", label: "Cách làm việc" },
  { value: "behavior", label: "Thói quen" },
];

const STEP_VERBS = { open: "Mở", page: "Mở trang", quit: "Đóng" } as const;
export const stepText = ({ kind, target }: Step) =>
  `${STEP_VERBS[kind]} ${kind === "page" ? target.replace(/^https:\/\/(www\.)?/, "").replace(/\/$/, "") : target}`;
export const stepsText = (steps: ReadonlyArray<Step>) =>
  steps
    .map(stepText)
    .join(", rồi ")
    .replace(/, rồi (Mở|Đóng)/g, (_, verb: string) => `, rồi ${verb.toLowerCase()}`);

/** Good runs in a row before the assistant may be trusted to run a skill itself. */
export const RUNS_BEFORE_TRUST = 3;
export interface SkillView {
  /** The version that runs now. Null until he approves one. */
  readonly active: SkillVersion | null;
  /** The newest version, when it still waits for his yes. */
  readonly waiting: SkillVersion | null;
  readonly canBeTrusted: boolean;
  /** Versions he approved before and may go back to, the newest first. */
  readonly earlier: ReadonlyArray<SkillVersion>;
}
export function viewOf({ current, versions }: Skill): SkillView {
  const active = versions.find(({ n }) => n === current) ?? null;
  const newest = versions.reduce<SkillVersion | null>(
    (best, version) => (best && best.n > version.n ? best : version),
    null,
  );
  return {
    active,
    waiting: newest?.trust === "proposed" ? newest : null,
    canBeTrusted: active?.trust === "approved" && active.good >= RUNS_BEFORE_TRUST,
    earlier: versions
      .filter(({ n, trust }) => n !== current && trust !== "proposed")
      .toSorted((left, right) => right.n - left.n),
  };
}

export const nameOfApp = ({ names }: Pick<Watching, "names">, id: string) => names[id] ?? id;
/** Open apps he may add, by name. */
export const addableApps = ({ apps, names, open }: Pick<Watching, "apps" | "names" | "open">) =>
  open
    .filter((id) => !apps.includes(id))
    .map((id) => ({ id, name: names[id] ?? id }))
    .toSorted((left, right) => left.name.localeCompare(right.name, "vi"));

const RECORD_KINDS: Readonly<Record<string, string>> = {
  title: "Cửa sổ",
  keys: "Phím tắt",
  click: "Nút",
  open: "Mở app",
  page: "Mở trang",
  quit: "Đóng app",
  do: "Dùng chuột và phím",
  skill: "Chạy skill",
};
export const kindText = (kind: string) => RECORD_KINDS[kind] ?? kind;
export const recordText = ({ text, target }: RecordItem) => text ?? target ?? "";

export const durationText = (ms: number) =>
  ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(1).replace(".", ",")} giây`;

const FAILURES: Readonly<Record<string, string>> = {
  text: "Cần có nội dung, dài nhất 500 ký tự.",
  secret: "Câu này giống mật khẩu hoặc khóa, nên không được giữ.",
  id: "Mục này không còn nữa.",
  full: "Trí nhớ đã đủ 500 mục. Xóa bớt rồi thêm.",
  phrases: "Câu gọi cần ít nhất hai từ.",
  "phrase in use": "Câu gọi này đã thuộc về một skill khác.",
  "name or source": "Tên cần có, dài nhất 60 ký tự.",
  version: "Bản này vừa thay đổi. Đọc lại rồi thử lại.",
  "not proven": `Skill cần chạy đúng ${RUNS_BEFORE_TRUST} lần liền.`,
};
/** The reason the helper gave, in words for him. */
export function failureText(error: unknown): string {
  const cause = error instanceof Error ? error.cause : null;
  const reason =
    typeof cause === "object" && cause !== null && "error" in cause ? String(cause.error) : "";
  return FAILURES[reason] ?? "T3 Companion không trả lời đúng. Thử lại sau ít giây.";
}
