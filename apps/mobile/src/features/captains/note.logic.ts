import { clockText } from "@t3tools/shared/dayPlan";

const FOLDERS = [
  ["@skills/", "03_agents/skills"],
  ["@agents/", "03_agents/brain-agents"],
] as const;
/** Where a note lies on the Mac. Skills and agents live beside the vault. */
export function placeOfNote(root: string, path: string) {
  const beside = FOLDERS.find(([prefix]) => path.startsWith(prefix));
  return beside
    ? { cwd: `${root}/${beside[1]}`, relativePath: path.slice(beside[0].length) }
    : { cwd: `${root}/01_brain`, relativePath: path };
}

const FRONTMATTER = /^---\n[\s\S]*?\n---\n/u;
const EXCERPT = 900;
/** The first words of a note as plain text, without its head, title and Markdown marks. */
export function excerptOf(text: string): string {
  const plain = text
    .replace(FRONTMATTER, "")
    .replace(/^#\s.*$/mu, "")
    .replace(/```[\s\S]*?```/gu, "")
    .replace(/!\[[^\]]*\]\([^)]*\)/gu, "")
    .replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/gu, "$1")
    .replace(/\[([^\]]*)\]\([^)]*\)/gu, "$1")
    .replace(/^[ \t]*(?:#+|>|[-*]|\|)[ \t]?/gmu, "")
    .replace(/[*`]{1,3}/gu, "")
    .replace(/^[ \t|:-]+$/gmu, "")
    .replace(/\n{2,}/gu, "\n\n")
    .trim();
  return plain.length <= EXCERPT ? plain : `${plain.slice(0, plain.lastIndexOf(" ", EXCERPT))}…`;
}

/** What the Brain says while it is not the Mac's latest. `savedAt` is null when it was not copied. */
export function savedText(savedAt: Date | null, now: Date, isAway: boolean): string {
  const away = isAway ? ["Chưa nối được máy Mac."] : [];
  if (savedAt === null) return away.join("");
  const at =
    savedAt.toDateString() === now.toDateString()
      ? `lúc ${clockText(savedAt.getHours() * 60 + savedAt.getMinutes())}`
      : `ngày ${savedAt.getDate()}/${savedAt.getMonth() + 1}`;
  return [...away, `Đây là bản em lưu ${at} ạ.`].join("\n");
}
