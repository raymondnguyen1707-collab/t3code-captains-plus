/* oxlint-disable t3code/no-untranslated-copy -- This belongs to a personal fork and is Vietnamese by design. */
import { create } from "zustand";

import {
  createNote,
  type Hit,
  type NoteFile,
  readBrain,
  readNote,
  saveNote,
  searchBrain,
} from "../companion/companion";
import { type Brain, brainOf, type Kind } from "./brain.logic";

/** The open note. `text` is what the person sees, `hash` names the version on disk it started from. */
export interface OpenNote {
  readonly path: string;
  readonly text: string;
  readonly hash: string;
  readonly state: "saved" | "unsaved" | "saving" | "failed";
  /** The text when the note was opened, for undoing the edits of this visit. */
  readonly opened: string;
  /** A newer version on disk, while there are unsaved edits. */
  readonly newer: NoteFile | null;
}
interface BrainState {
  readonly brain: Brain | null;
  /** Null until the first answer. */
  readonly isOffline: boolean | null;
  readonly withArchive: boolean;
  readonly hidden: ReadonlySet<Kind>;
  readonly selected: string | null;
  readonly note: OpenNote | null;
  readonly noteError: string | null;
  readonly isEditing: boolean;
  readonly past: ReadonlyArray<string>;
  readonly future: ReadonlyArray<string>;
  readonly query: string;
  readonly found: { readonly hits: ReadonlyArray<Hit>; readonly total: number } | null;
  readonly lit: ReadonlySet<string>;
}
const NOTHING: ReadonlySet<never> = new Set<never>();

export const useBrain = create<BrainState>(() => ({
  brain: null,
  isOffline: null,
  withArchive: false,
  hidden: NOTHING,
  selected: null,
  note: null,
  noteError: null,
  isEditing: false,
  past: [],
  future: [],
  query: "",
  found: null,
  lit: NOTHING,
}));
const set = useBrain.setState;
const get = useBrain.getState;

const SAVE_AFTER_MS = 1_200;
let saveTimer = 0;

/** Reads the vault again. Most calls find nothing new and change nothing. */
export async function refreshBrain(): Promise<void> {
  const { withArchive, brain } = get();
  try {
    const graph = await readBrain(withArchive, brain?.version ?? "");
    if (withArchive !== get().withArchive) return;
    if (!graph.isSame) {
      set({ brain: brainOf(graph.version, graph.nodes, graph.links) });
      await followDisk();
    }
    set({ isOffline: false });
  } catch {
    set({ isOffline: true });
  }
}

/** An agent may write the open note. Without own edits it is simply shown again. */
async function followDisk() {
  const { note } = get();
  if (!note || note.state === "saving") return;
  const file = await readNote(note.path).catch(() => null);
  const now = get().note;
  if (!file || !now || now.path !== file.path || now.hash === file.hash || now.state === "saving")
    return;
  if (now.state === "saved") set({ note: { ...now, text: file.text, hash: file.hash } });
  else set({ note: { ...now, newer: file } });
}

export async function setArchive(withArchive: boolean): Promise<void> {
  set({ withArchive });
  await refreshBrain();
  const { query } = get();
  if (query !== "") await search(query);
}
export const toggleKind = (kind: Kind) =>
  set(({ hidden }) => {
    const next = new Set(hidden);
    if (!next.delete(kind)) next.add(kind);
    return { hidden: next };
  });

async function load(path: string) {
  if (!(await canLeave())) return false;
  set({ selected: path, note: null, noteError: null, isEditing: false });
  try {
    const { text, hash } = await readNote(path);
    if (get().selected === path)
      set({ note: { path, text, hash, state: "saved", opened: text, newer: null } });
  } catch {
    if (get().selected === path)
      set({ noteError: "Chưa đọc được note này. File có thể vừa được đổi tên hoặc chuyển đi." });
  }
  return true;
}

/** Opens a note and remembers the one before it, unless edits there still wait for a decision. */
export async function openNote(path: string): Promise<void> {
  const { selected, past, withArchive } = get();
  if (selected === path) return;
  if (path.startsWith("99_Archive/") && !withArchive) await setArchive(true);
  if (await load(path))
    set({ past: selected === null ? past : [...past, selected].slice(-60), future: [] });
}
export async function goBack(): Promise<void> {
  const { past, future, selected } = get();
  const path = past.at(-1);
  if (path !== undefined && (await load(path)))
    set({ past: past.slice(0, -1), future: selected === null ? future : [selected, ...future] });
}
export async function goForward(): Promise<void> {
  const { past, future, selected } = get();
  const [path, ...rest] = future;
  if (path !== undefined && (await load(path)))
    set({ future: rest, past: selected === null ? past : [...past, selected] });
}
export async function closeNote(): Promise<void> {
  if (!(await canLeave())) return;
  const { selected, past } = get();
  set({
    selected: null,
    note: null,
    noteError: null,
    past: selected === null ? past : [...past, selected],
    future: [],
  });
}

export const setEditing = (isEditing: boolean) => set({ isEditing });

export function writeNote(text: string): void {
  const { note } = get();
  if (!note) return;
  // While a save runs, the text it holds is older than this one, and the save will notice.
  set({ note: { ...note, text, state: note.state === "saving" ? "saving" : "unsaved" } });
  window.clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => void flushNote(), SAVE_AFTER_MS);
}

let saving: Promise<void> | null = null;

/** Saves what is not on disk yet. A newer version on disk is never written over without a choice. */
export async function flushNote(): Promise<void> {
  window.clearTimeout(saveTimer);
  // Two saves at once would each name the same version, and the second would look like a conflict.
  while (saving) await saving;
  const { note } = get();
  if (!note || note.newer || (note.state !== "unsaved" && note.state !== "failed")) return;
  saving = save(note);
  await saving;
}

async function save(note: OpenNote): Promise<void> {
  const { path, text, hash } = note;
  set({ note: { ...note, state: "saving" } });
  const answer = await saveNote(path, text, hash).catch(() => null);
  saving = null;
  const now = get().note;
  if (!now || now.path !== path) return;
  if (answer === null) return set({ note: { ...now, state: "failed" } });
  if (!answer.isSaved) return set({ note: { ...now, state: "unsaved", newer: answer } });
  const isDone = now.text === text;
  set({ note: { ...now, hash: answer.hash, state: isDone ? "saved" : "unsaved" } });
  if (isDone) void refreshBrain();
  else saveTimer = window.setTimeout(() => void flushNote(), SAVE_AFTER_MS);
}

/** Saves first. False while the text is not on disk, so no edit is lost by leaving. */
async function canLeave(): Promise<boolean> {
  await flushNote();
  // Words typed during that save still wait.
  if (get().note?.state === "unsaved") await flushNote();
  return (get().note?.state ?? "saved") === "saved";
}

/** Gives up the edits that could not be saved. */
export const dropEdits = () => set({ selected: null, note: null, noteError: null });

export function takeNewer(): void {
  const { note } = get();
  if (note?.newer)
    set({
      note: { ...note, text: note.newer.text, hash: note.newer.hash, newer: null, state: "saved" },
    });
}
export async function keepMine(): Promise<void> {
  const { note } = get();
  if (!note?.newer) return;
  set({ note: { ...note, hash: note.newer.hash, newer: null, state: "unsaved" } });
  await flushNote();
}

/** Returns what went wrong, or null. */
export async function addNote(folder: string, title: string): Promise<string | null> {
  try {
    const { path } = await createNote(folder, title);
    await refreshBrain();
    await openNote(path);
    setEditing(true);
    return null;
  } catch (error) {
    return error instanceof Error && error.message.endsWith("409")
      ? "Đã có note tên này trong thư mục."
      : "Chưa tạo được. Tên không dùng các ký tự / \\ : | # ^ [ ].";
  }
}

let asked = 0;
export async function search(query: string): Promise<void> {
  asked += 1;
  const mine = asked;
  set(query.trim() === "" ? { query, found: null } : { query });
  if (query.trim().length < 2) return;
  await new Promise((resolve) => window.setTimeout(resolve, 180));
  if (mine !== asked) return;
  const found = await searchBrain(query, get().withArchive).catch(() => null);
  if (mine === asked && found) set({ found });
}

export function lightNotes(paths: ReadonlyArray<string>): void {
  const { lit } = get();
  if (lit.size !== paths.length || paths.some((path) => !lit.has(path)))
    set({ lit: new Set(paths) });
}
