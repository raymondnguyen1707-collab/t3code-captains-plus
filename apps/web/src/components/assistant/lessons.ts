/** Sentences the assistant worked out once, kept in this browser so the next time needs no model. */
import * as Schema from "effect/Schema";

import {
  readLocalStorageValue,
  useLocalStorage,
  writeLocalStorageValue,
} from "../../hooks/useLocalStorage";
import { type Lesson, lessonKey } from "./assistant.logic";

const KEY = "t3code:voice:lessons:v1";
const Lessons = Schema.Array(Schema.Struct({ said: Schema.String, command: Schema.String }));
const NONE: ReadonlyArray<Lesson> = [];
const KEPT = 2_000;
/** "Sai rồi" this soon after is about what was done from memory. */
const RECENT_MS = 2 * 60_000;
let recent: { said: string; at: number } | null = null;

const change = (work: (lessons: ReadonlyArray<Lesson>) => ReadonlyArray<Lesson>) => {
  try {
    writeLocalStorageValue(KEY, work, NONE, Lessons);
  } catch {
    // Storage is full or blocked: the sentence goes through the assistant again.
  }
};
const markRecent = (said: string) => {
  recent = { said, at: Date.now() };
};

export function learn(lesson: Lesson) {
  change((lessons) => [...lessons.filter(({ said }) => said !== lesson.said), lesson].slice(-KEPT));
  markRecent(lesson.said);
}

export const forgetLesson = (said: string) =>
  change((lessons) => lessons.filter((lesson) => lesson.said !== said));

/** The command these words stood for before, or null. */
export function recall(words: string): Lesson | null {
  const key = lessonKey(words);
  const lesson = readLocalStorageValue(KEY, NONE, Lessons).find(({ said }) => said === key);
  if (!lesson) return null;
  markRecent(key);
  return lesson;
}

/** Forgets the sentence just learned or used, and gives it back. */
export function forgetRecent(): string | null {
  const said = recent && Date.now() - recent.at < RECENT_MS ? recent.said : null;
  recent = null;
  if (said !== null) forgetLesson(said);
  return said;
}

export const useLessons = () => useLocalStorage(KEY, NONE, Lessons)[0];
