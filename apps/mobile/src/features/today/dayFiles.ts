import { EnvironmentId, type ProjectReadFileResult, ThreadId } from "@t3tools/contracts";
import { Block, Meeting, Plan } from "@t3tools/shared/dayPlan";
import { parseHabitAnswers, parsePhoneDay } from "@t3tools/shared/phoneHabits";
import * as Schema from "effect/Schema";
import { AsyncResult, Atom } from "effect/reactivity";

import { projectEnvironment } from "../../state/projects";
import { serverEnvironment } from "../../state/server";

/** Where T3 Companion and the assistant keep the day on the Mac, below its home folder. */
const FOLDER = "Library/Application Support/T3 Companion";
export const HISTORY_DAYS = 18;

/** The companion's folder on a Mac, once that Mac is connected. */
export const companionFolderAtom = Atom.family((environmentId: EnvironmentId) =>
  Atom.make((get) => {
    const home = get(serverEnvironment.configValueAtom(environmentId))?.homeDirectory;
    return home === undefined ? null : `${home}/${FOLDER}`;
  }),
);

export const dayNameOf = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
export function daysBefore(day: string, count: number): ReadonlyArray<string> {
  const [year, month, date] = day.split("-").map(Number);
  return Array.from({ length: count }, (_, index) =>
    dayNameOf(new Date(year!, month! - 1, date! - index)),
  );
}

const decodeText = <T, E>(schema: Schema.Codec<T, E>) => {
  const decode = Schema.decodeUnknownOption(Schema.fromJsonString(schema));
  return (text: string | null): T | null => {
    const value = text === null ? null : decode(text);
    return value?._tag === "Some" ? value.value : null;
  };
};
const toRoutine = decodeText(Schema.Array(Block));
const toPlan = decodeText(Plan);
const toDone = decodeText(Schema.Array(Schema.String));
const toAssistant = decodeText(Schema.Struct({ threadId: Schema.String }));
const toLark = decodeText(Schema.Struct({ events: Schema.Array(Meeting) }));

const fileAtom = (environmentId: EnvironmentId, cwd: string, relativePath: string) =>
  projectEnvironment.readFile({ environmentId, input: { cwd, relativePath, allowMissing: true } });

const contentsOf = (file: ProjectReadFileResult | null) =>
  file === null || file.exists === false || file.truncated ? null : file.contents;
export const doneFileAtom = (
  { environmentId, cwd }: { readonly environmentId: EnvironmentId; readonly cwd: string },
  day: string,
) => fileAtom(environmentId, cwd, `done/${day}.json`);
export const doneIn = (file: ProjectReadFileResult) => toDone(contentsOf(file));

/** The thread of the assistant on a Mac, or null. */
export const assistantThreadAtom = Atom.family((environmentId: EnvironmentId) =>
  Atom.make((get) => {
    const cwd = get(companionFolderAtom(environmentId));
    if (cwd === null) return null;
    const file = AsyncResult.getOrElse(
      get(fileAtom(environmentId, cwd, "assistant.json")),
      () => null,
    );
    const threadId = toAssistant(contentsOf(file))?.threadId;
    return threadId === undefined ? null : ThreadId.make(threadId);
  }),
);

/** The day on one Mac. `files` are the atoms to refresh, since the server does not push file changes. */
export const dayFilesAtom = Atom.family((key: string) => {
  const [environment = "", day = ""] = key.split("\n");
  const environmentId = EnvironmentId.make(environment);
  return Atom.make((get) => {
    const cwd = get(companionFolderAtom(environmentId));
    if (cwd === null) return null;
    const files: Array<Atom.Atom<unknown>> = [];
    let isLoading = false;
    let isUnreachable = false;
    const text = (path: string): string | null => {
      const atom = fileAtom(environmentId, cwd, path);
      files.push(atom);
      const result = get(atom);
      if (result._tag === "Initial") isLoading = true;
      if (result._tag === "Failure") isUnreachable = true;
      return contentsOf(AsyncResult.getOrElse(result, () => null));
    };
    const threadId = toAssistant(text("assistant.json"))?.threadId;
    return {
      environmentId,
      cwd,
      assistantThreadId: threadId === undefined ? null : ThreadId.make(threadId),
      routine: toRoutine(text("routine.json")) ?? [],
      plan: toPlan(text(`plans/${day}.json`)),
      done: toDone(text(`done/${day}.json`)) ?? [],
      meetings: toLark(text(`lark/${day}.json`))?.events ?? [],
      answers: parseHabitAnswers(text("phone/answers.json") ?? ""),
      phoneDays: daysBefore(day, HISTORY_DAYS).flatMap(
        (name) => parsePhoneDay(text(`phone/${name}.json`) ?? "") ?? [],
      ),
      isLoading,
      isUnreachable,
      files,
    };
  });
});
export type DayFiles = NonNullable<Atom.Type<ReturnType<typeof dayFilesAtom>>>;
export const dayKeyOf = (environmentId: EnvironmentId, day: string) => `${environmentId}\n${day}`;
