import { Block, Meeting, Plan } from "@t3tools/shared/dayPlan";
import * as Schema from "effect/Schema";
import { create } from "zustand";

export { type Block, BlockKind, type Plan } from "@t3tools/shared/dayPlan";

/** T3 Companion, the helper app on this Mac that reads pages and translates without a cloud service. */
const COMPANION_URL = "http://127.0.0.1:18990";

const decode = <T, E>(schema: Schema.Codec<T, E>) => Schema.decodeUnknownSync(schema);

/** An error carries the reason the helper gave as its cause. */
export async function ask(path: string, timeoutMs: number, body?: unknown): Promise<unknown> {
  const response = await fetch(`${COMPANION_URL}${path}`, {
    method: body === undefined ? "GET" : "POST",
    credentials: "omit",
    headers: { "x-t3-companion": "1", "content-type": "application/json" },
    signal: AbortSignal.timeout(timeoutMs),
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  if (!response.ok) {
    const answer: unknown = await response.json().catch(() => null);
    throw new Error(`Companion answered ${response.status}`, { cause: answer });
  }
  return response.json();
}

const Health = decode(
  Schema.Struct({ translation: Schema.Literals(["ready", "needs-download", "unsupported"]) }),
);
export type TranslationState = ReturnType<typeof Health>["translation"] | "offline";

export async function readTranslationState(): Promise<TranslationState> {
  try {
    return Health(await ask("/health", 3_000)).translation;
  } catch {
    return "offline";
  }
}

const GeminiKey = decode(Schema.Struct({ hasKey: Schema.Boolean }));
const GeminiToken = decode(Schema.Struct({ token: Schema.NullOr(Schema.String) }));
/** The key stays with the helper. This window only ever sends it there and asks for tokens. */
export const readGeminiKey = async () => GeminiKey(await ask("/gemini", 3_000)).hasKey;
export const saveGeminiKey = async (key: string) =>
  GeminiKey(await ask("/gemini/key", 10_000, { key })).hasKey;
export const forgetGeminiKey = async () => GeminiKey(await ask("/gemini/forget", 3_000, {})).hasKey;
export const readGeminiToken = async () =>
  GeminiToken(await ask("/gemini/token", 10_000, {})).token;

const NullableText = Schema.NullOr(Schema.String);

const isPlan = Schema.is(Plan);
/** The thread the assistant lives in. */
const Assistant = Schema.Struct({ environmentId: Schema.String, threadId: Schema.String });
export type Assistant = typeof Assistant.Type;
const isAssistant = Schema.is(Assistant);

const Day = decode(
  Schema.Struct({
    routine: Schema.Array(Block),
    done: Schema.Array(Schema.String),
    plan: Schema.Unknown,
    assistant: Schema.Unknown,
  }),
);
export async function readDay(day: string) {
  const { routine, done, plan, assistant } = Day(await ask(`/day?day=${day}`, 5_000));
  return {
    routine,
    done,
    plan: isPlan(plan) ? plan : null,
    isPlanBroken: plan !== null && !isPlan(plan),
    assistant: isAssistant(assistant) ? assistant : null,
  };
}

const Lark = decode(
  Schema.Struct({
    events: Schema.Array(Meeting),
    tasks: Schema.Array(
      Schema.Struct({
        id: Schema.String,
        title: Schema.String,
        due: NullableText,
        link: NullableText,
      }),
    ),
    calendarOk: Schema.Boolean,
    tasksOk: Schema.Boolean,
  }),
);
export type LarkDay = ReturnType<typeof Lark>;
export const readLark = async (day: string, fresh = false) =>
  Lark(await ask(`/lark?day=${day}${fresh ? "&fresh=1" : ""}`, 40_000));

const Activity = decode(
  Schema.Struct({
    isPaused: Schema.Boolean,
    browsers: Schema.Array(
      Schema.Struct({
        id: Schema.String,
        name: Schema.String,
        state: Schema.Literals(["granted", "denied", "ask"]),
      }),
    ),
    totals: Schema.Record(Schema.String, Schema.Number),
    top: Schema.Array(
      Schema.Struct({ name: Schema.String, kind: Schema.String, seconds: Schema.Number }),
    ),
    streakSeconds: Schema.Number,
    limitSeconds: Schema.Number,
  }),
);
export type ActivityReport = ReturnType<typeof Activity>;
export const readActivity = async (day: string) =>
  Activity(await ask(`/activity?day=${day}`, 5_000));

export const saveRoutine = (blocks: ReadonlyArray<Block>) => ask("/routine", 5_000, blocks);
const Done = decode(Schema.Struct({ done: Schema.Array(Schema.String) }));
export const saveDone = async (day: string, id: string, isDone: boolean) =>
  Done(await ask("/done", 5_000, { day, id, isDone })).done;
export const pauseActivity = (isPaused: boolean) => ask("/activity/pause", 5_000, { isPaused });
export const askActivityPermission = () => ask("/activity/permission", 5_000, {});
export const forgetActivity = (day: string) => ask(`/activity/forget?day=${day}`, 5_000, {});

const Texts = decode(Schema.Struct({ texts: Schema.Array(Schema.String) }));
/** English to Vietnamese, on this Mac. Answers keep the order of the questions. */
export async function translateTexts(texts: ReadonlyArray<string>): Promise<ReadonlyArray<string>> {
  const answer = Texts(await ask("/translate", 120_000, { texts }));
  if (answer.texts.length !== texts.length) throw new Error("Companion skipped a text");
  return answer.texts;
}

export const openTranslationSetup = () => ask("/translate/setup", 5_000, {});

const Page = decode(Schema.Struct({ url: Schema.String, html: Schema.String }));
export const readPage = async (url: string) =>
  Page(await ask(`/page?url=${encodeURIComponent(url)}`, 30_000));

const Graph = decode(
  Schema.Struct({
    version: Schema.String,
    isSame: Schema.Boolean,
    nodes: Schema.Array(Schema.Tuple([Schema.String, Schema.String, Schema.Number, Schema.Number])),
    links: Schema.Array(Schema.Number),
  }),
);
/** Every note of the vault, straight from its files. With the current version it answers `isSame`. */
export const readBrain = async (withArchive: boolean, since: string) =>
  Graph(await ask(`/brain/graph?archive=${withArchive ? 1 : 0}&since=${since}`, 30_000));

const NoteFile = decode(
  Schema.Struct({ path: Schema.String, text: Schema.String, hash: Schema.String }),
);
export type NoteFile = ReturnType<typeof NoteFile>;
export const readNote = async (path: string) =>
  NoteFile(await ask(`/brain/note?path=${encodeURIComponent(path)}`, 10_000));
const SavedNote = decode(
  Schema.Struct({
    path: Schema.String,
    text: Schema.String,
    hash: Schema.String,
    isSaved: Schema.Boolean,
  }),
);
/** Saves over the version with the hash `base`. A file that changed since is kept, and returned. */
export const saveNote = async (path: string, text: string, base: string) =>
  SavedNote(await ask("/brain/note", 10_000, { path, text, base }));
export const createNote = async (folder: string, title: string) =>
  NoteFile(await ask("/brain/create", 10_000, { folder, title }));

const Hits = decode(
  Schema.Struct({
    hits: Schema.Array(Schema.Struct({ path: Schema.String, line: Schema.String })),
    total: Schema.optional(Schema.Number),
  }),
);
export type Hit = ReturnType<typeof Hits>["hits"][number];
export const searchBrain = async (query: string, withArchive: boolean) => {
  const { hits, total } = Hits(
    await ask(
      `/brain/search?q=${encodeURIComponent(query)}&archive=${withArchive ? 1 : 0}`,
      30_000,
    ),
  );
  return { hits, total: total ?? hits.length };
};

export async function readPicture(path: string, note: string): Promise<Blob> {
  const query = `path=${encodeURIComponent(path)}&from=${encodeURIComponent(note)}`;
  const response = await fetch(`${COMPANION_URL}/brain/picture?${query}`, {
    credentials: "omit",
    headers: { "x-t3-companion": "1" },
    signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok) throw new Error(`Companion answered ${response.status}`);
  return response.blob();
}

const Ring = decode(
  Schema.Struct({
    n: Schema.Number,
    /** Null when nobody rang since the helper started. */
    secondsAgo: Schema.NullOr(Schema.Number),
    distraction: Schema.NullOr(Schema.Struct({ site: Schema.String, minutes: Schema.Number })),
  }),
);
/** Answers when the assistant is called from anywhere on this Mac, or after a quiet while. */
export const waitForRing = async (after: number) => Ring(await ask(`/ring?after=${after}`, 60_000));

/** Brings T3 forward, when the assistant opened a screen while he works elsewhere. */
export const showT3Window = () => ask("/voice/show", 2_000, {});

const Opened = decode(Schema.Struct({ name: NullableText }));
/** Opens the installed app with exactly this name. Null when there is none. */
export const openMacApp = async (name: string, waitedMs?: number) =>
  Opened(await ask("/hands/open", 5_000, { request: name, waitedMs })).name;

const SkillRun = decode(
  Schema.Struct({ name: NullableText, isDone: Schema.Boolean, text: Schema.String }),
);
/** Runs the learned skill that answers to exactly these words. Its name is null when there is none. */
export const runSkill = async (words: string, waitedMs?: number) =>
  SkillRun(await ask("/skills/run", 30_000, { words, waitedMs }));

/** Opens a web page in the default browser. */
export const openMacPage = async (url: string): Promise<void> => {
  await ask("/hands/page", 5_000, { request: url });
};
const Quit = decode(Schema.Struct({ name: NullableText, isClosed: Schema.Boolean }));
/** Asks the running app with exactly this name to quit. It may still ask him to save something. */
export const quitMacApp = async (name: string, waitedMs?: number) =>
  Quit(await ask("/hands/quit", 5_000, { request: name, waitedMs }));

const HandsResult = decode(Schema.Struct({ isDone: Schema.Boolean, text: Schema.String }));
export type HandsResult = ReturnType<typeof HandsResult>;
/** OpenDive gives up after 6 minutes. */
const HANDS_TIMEOUT_MS = 380_000;
/** Requests that OpenDive works on. It sees this window meanwhile, so message apps are not shown. */
export const useMacWork = create<{ readonly running: number }>(() => ({ running: 0 }));
const countMacWork = (change: number) =>
  useMacWork.setState(({ running }) => ({ running: running + change }));
/** Does a request with the mouse and keyboard of this Mac. During a run it is added to that run. */
export async function workOnMac(request: string) {
  countMacWork(1);
  try {
    return HandsResult(await ask("/hands/do", HANDS_TIMEOUT_MS, { request }));
  } finally {
    countMacWork(-1);
  }
}
export const stopMac = () => ask("/hands/stop", 5_000, {});

const OrbPlace = decode(Schema.Struct({ isShown: Schema.optional(Schema.Boolean) }));
/**
 * What voice mode is doing, for the orb the helper floats over other apps. Answers whether the
 * helper draws the orb now: then this window must not draw a second one.
 */
export const tellVoiceState = async (state: {
  readonly phase: string;
  readonly level: number;
  readonly caption: string;
}) => OrbPlace(await ask("/voice/state", 2_000, state)).isShown === true;
