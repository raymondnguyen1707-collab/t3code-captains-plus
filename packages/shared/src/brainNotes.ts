export const KINDS = [
  { kind: "project", label: "Projects", color: "#4f9dff" },
  { kind: "domain", label: "Domains", color: "#46d391" },
  { kind: "knowledge", label: "Knowledge", color: "#f5b83d" },
  { kind: "decision", label: "Decisions", color: "#f2566d" },
  { kind: "skill", label: "Skills", color: "#ad7bff" },
  { kind: "agent", label: "Agents", color: "#3fe0e6" },
  { kind: "inbox", label: "Inbox", color: "#ff93dc" },
  { kind: "archive", label: "Archive", color: "#7d8aa3" },
] as const;
export type Kind = (typeof KINDS)[number]["kind"];
export const colorOf = (kind: Kind) => KINDS.find((one) => one.kind === kind)!.color;

const FOLDER_KINDS: Record<string, Kind> = {
  "01_Inbox": "inbox",
  "02_Projects": "project",
  "03_Domains": "domain",
  "04_Knowledge": "knowledge",
  "05_Decisions": "decision",
  "99_Archive": "archive",
  "@skills": "skill",
};
/**
 * The two files at the root, AGENTS and INDEX, tell agents how to work, so they count as agents.
 * A folder of some other vault is plain knowledge.
 */
export const kindOf = (path: string): Kind =>
  FOLDER_KINDS[path.split("/")[0]!] ??
  (/^(@agents\/|(AGENTS|INDEX)\.md$)/u.test(path) ? "agent" : "knowledge");

export interface Note {
  readonly path: string;
  readonly title: string;
  readonly kind: Kind;
  /** Notes of one project or topic stay together. */
  readonly group: string;
  readonly modified: number;
}
export interface Brain {
  readonly version: string;
  readonly notes: ReadonlyArray<Note>;
  /** Pairs of note numbers, from and to. */
  readonly links: ReadonlyArray<number>;
  readonly degrees: ReadonlyArray<number>;
  readonly byPath: ReadonlyMap<string, number>;
  readonly from: ReadonlyArray<ReadonlyArray<number>>;
  readonly to: ReadonlyArray<ReadonlyArray<number>>;
}

export function brainOf(
  version: string,
  rows: ReadonlyArray<readonly [string, string, number, number]>,
  links: ReadonlyArray<number>,
): Brain {
  const notes = rows.map(([path, title, modified]) => ({
    path,
    title,
    modified,
    kind: kindOf(path),
    group: path.split("/").slice(0, 2).join("/"),
  }));
  const from: number[][] = notes.map(() => []);
  const to: number[][] = notes.map(() => []);
  for (let i = 0; i < links.length; i += 2) {
    from[links[i]!]!.push(links[i + 1]!);
    to[links[i + 1]!]!.push(links[i]!);
  }
  return {
    version,
    notes,
    links,
    from,
    to,
    degrees: notes.map((_, i) => from[i]!.length + to[i]!.length),
    byPath: new Map(notes.map(({ path }, i) => [path, i])),
  };
}

const nameOf = (path: string) => path.slice(path.lastIndexOf("/") + 1).replace(/\.md$/iu, "");
export const folderOf = (path: string) => path.slice(0, Math.max(0, path.lastIndexOf("/")));

/** Follows `.` and `..`, so `a/b/../c` reads `a/c`. Skills and agents lie outside the vault. */
function joinPath(folder: string, target: string): string {
  const root = folder.startsWith("@skills")
    ? ["03_agents", "skills", ...folder.split("/").slice(1)]
    : folder.startsWith("@agents")
      ? ["03_agents", "brain-agents", ...folder.split("/").slice(1)]
      : ["01_brain", ...folder.split("/")];
  const parts = root.filter(Boolean);
  for (const part of target.split("/")) {
    if (part === "..") parts.pop();
    else if (part !== "." && part !== "") parts.push(part);
  }
  return parts
    .join("/")
    .replace(/^01_brain\//u, "")
    .replace(/^03_agents\/skills\//u, "@skills/")
    .replace(/^03_agents\/brain-agents\//u, "@agents/");
}

/** The note a link means, as the companion resolves it for the graph. */
export function resolveLink(brain: Brain, source: string, raw: string): string | null {
  const written = raw.split("#")[0]!.trim().normalize("NFC");
  if (written === "") return null;
  let target = written;
  try {
    target = decodeURIComponent(written);
  } catch {
    // A stray % is part of the name.
  }
  const file = /\.md$/iu.test(target) ? target : `${target}.md`;
  const near = joinPath(folderOf(source), file);
  for (const path of [file, near]) if (brain.byPath.has(path)) return path;
  const tail = `/${file.replace(/^(\.\.?\/)+/u, "")}`.toLowerCase();
  // A live note wins over an archived one, then the shortest path wins.
  const rank = (path: string) => path.length + (kindOf(path) === "archive" ? 10_000 : 0);
  let best: string | null = null;
  for (const { path } of brain.notes)
    if (`/${path}`.toLowerCase().endsWith(tail) && (best === null || rank(path) < rank(best)))
      best = path;
  return best;
}

export const NOTE_HREF = "#brain:";
const MISSING_HREF = "#brain-missing";
const linkText = (text: string) => text.replace(/[[\]]/gu, "\\$&");

/** Turns links between notes into links this window can follow. Code stays as written. */
export function linkNotes(brain: Brain, source: string, text: string): string {
  const href = (target: string) => {
    const path = resolveLink(brain, source, target);
    return path === null ? MISSING_HREF : NOTE_HREF + encodeURIComponent(path);
  };
  return text
    .split(/(^```[\s\S]*?^```[^\n]*$|`[^`\n]+`)/mu)
    .map((part, i) =>
      i % 2 === 1
        ? part
        : part
            .replace(
              /(?<!!)\[\[([^\]|\n]+?)(?:\\?\|([^\]\n]+))?\]\]/gu,
              (_, target: string, label?: string) =>
                target.startsWith("#")
                  ? linkText(label ?? target.slice(1))
                  : `[${linkText(label ?? nameOf(target.split("#")[0]!))}](${href(target)})`,
            )
            .replace(
              /\]\((?:<([^>\n]+\.md(?:#[^>\n]*)?)>|((?!\w+:\/\/|#)[^)\s]+\.md(?:#[^)\s]*)?))\)/gu,
              (_, angled?: string, plain?: string) => `](${href((angled ?? plain)!)})`,
            ),
    )
    .join("");
}

export interface Picture {
  readonly path: string;
  readonly alt: string;
}
/** Pictures are read by the companion, so they are taken out of the text and shown below it. */
export function takePictures(text: string): {
  readonly text: string;
  readonly pictures: ReadonlyArray<Picture>;
} {
  const pictures: Picture[] = [];
  const keep = (path: string, alt: string) => {
    pictures.push({ path, alt: alt || nameOf(path) });
    return `*(Ảnh ${pictures.length}: ${linkText(alt || nameOf(path))})*`;
  };
  const rest = text
    .replace(/!\[\[([^\]|\n]+\.(?:png|jpe?g|gif|webp))(?:\|[^\]\n]*)?\]\]/giu, (_, path: string) =>
      keep(path, ""),
    )
    .replace(
      /!\[([^\]\n]*)\]\((?!\w+:)<?([^)>\n]+\.(?:png|jpe?g|gif|webp))>?\)/giu,
      (_, alt: string, path: string) => keep(decodeURI(path), alt),
    );
  return { text: rest, pictures };
}

const FRONTMATTER = /^\uFEFF?---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/u;
/** Splits the properties from the body. Only simple `key: value` lines are listed. */
export function splitNote(text: string) {
  const match = FRONTMATTER.exec(text);
  if (!match) return { properties: [], body: text };
  const properties = match[1]!.split(/\r?\n/u).flatMap((line) => {
    const pair = /^([\w-]+):\s*(\S.*)$/u.exec(line);
    if (!pair || /^["']?["']?$|^null$|^\[\]$/u.test(pair[2]!)) return [];
    return [{ key: pair[1]!, value: pair[2]!.replace(/^(["'])(.*)\1$/u, "$2") }];
  });
  return { properties, body: text.slice(match[0].length) };
}

/** The notes that a command, a file read or an answer names. */
export function notesNamed(brain: Brain, text: string): ReadonlyArray<string> {
  const found = new Set<string>();
  for (const [raw] of text.normalize("NFC").matchAll(/[\p{L}\p{N}\p{M}_@.\-/]+\.md/gu)) {
    const path = raw
      .replace(/^.*01_brain\//u, "")
      .replace(/^.*03_agents\/skills\//u, "@skills/")
      .replace(/^.*03_agents\/brain-agents\//u, "@agents/")
      .replace(/^(\.\.?\/)+/u, "");
    if (brain.byPath.has(path)) found.add(path);
  }
  return [...found];
}

export interface Folder {
  readonly name: string;
  readonly path: string;
  readonly count: number;
  readonly folders: ReadonlyArray<Folder>;
  readonly notes: ReadonlyArray<Note>;
}
export function foldersOf(notes: ReadonlyArray<Note>, path = ""): Folder {
  const depth = path === "" ? 0 : path.split("/").length;
  const inside = new Map<string, Note[]>();
  const here: Note[] = [];
  for (const note of notes) {
    const parts = note.path.split("/");
    if (parts.length === depth + 1) here.push(note);
    else {
      const name = parts[depth]!;
      const list = inside.get(name);
      if (list) list.push(note);
      else inside.set(name, [note]);
    }
  }
  return {
    name: path.slice(path.lastIndexOf("/") + 1),
    path,
    count: notes.length,
    folders: [...inside].map(([name, list]) =>
      foldersOf(list, path === "" ? name : `${path}/${name}`),
    ),
    notes: here,
  };
}

/** The unfinished `[[name` before the cursor, or null. */
export function openLink(
  text: string,
  cursor: number,
): { readonly at: number; readonly query: string } | null {
  const before = text.slice(Math.max(0, cursor - 120), cursor);
  const match = /\[\[([^\]\n|#]*)$/u.exec(before);
  return match ? { at: cursor - match[1]!.length, query: match[1]! } : null;
}

export const foldText = (text: string) =>
  text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/đ/gu, "d");

export function suggestNotes(brain: Brain, query: string, limit = 8): ReadonlyArray<Note> {
  const words = foldText(query).split(/\s+/u).filter(Boolean);
  return brain.notes
    .map((note, i) => ({
      note,
      degree: brain.degrees[i]!,
      text: foldText(`${note.title} ${note.path}`),
    }))
    .filter(
      ({ note, text }) => !note.path.startsWith("@") && words.every((word) => text.includes(word)),
    )
    .sort((a, b) => b.degree - a.degree)
    .slice(0, limit)
    .map(({ note }) => note);
}
