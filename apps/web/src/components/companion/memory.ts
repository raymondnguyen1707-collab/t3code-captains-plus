import * as Schema from "effect/Schema";

import { ask } from "./companion";

const decode = <T, E>(schema: Schema.Codec<T, E>) => Schema.decodeUnknownSync(schema);
/** The helper waits a minute for his click, so the window waits longer. */
const APPROVAL_TIMEOUT_MS = 75_000;

export const Layer = Schema.Literals(["behavior", "workflow", "preference", "decision"]);
export type Layer = typeof Layer.Type;
const Item = Schema.Struct({
  id: Schema.String,
  layer: Layer,
  text: Schema.String,
  source: Schema.String,
  updatedAt: Schema.String,
  corrected: Schema.Number,
});
export type MemoryItem = typeof Item.Type;

const Step = Schema.Struct({
  kind: Schema.Literals(["open", "page", "quit"]),
  target: Schema.String,
});
export type Step = typeof Step.Type;
const Version = Schema.Struct({
  n: Schema.Number,
  phrases: Schema.Array(Schema.String),
  steps: Schema.Array(Step),
  trust: Schema.Literals(["proposed", "approved", "trusted"]),
  source: Schema.String,
  createdAt: Schema.String,
  good: Schema.Number,
  bad: Schema.Number,
});
export type SkillVersion = typeof Version.Type;
const Skill = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  /** The version that runs. 0 until he approves one. */
  current: Schema.Number,
  versions: Schema.Array(Version),
});
export type Skill = typeof Skill.Type;
const Suggestion = Schema.Struct({
  steps: Schema.Array(Step),
  days: Schema.Number,
  times: Schema.Number,
});
export type Suggestion = typeof Suggestion.Type;

const Memory = decode(
  Schema.Struct({
    items: Schema.Array(Item),
    skills: Schema.Array(Skill),
    suggestions: Schema.Array(Suggestion),
    habits: Schema.Array(
      Schema.Struct({
        place: Schema.String,
        minutes: Schema.Number,
        days: Schema.Number,
        busiestHour: Schema.Number,
      }),
    ),
    shortcuts: Schema.Array(
      Schema.Struct({ app: Schema.String, keys: Schema.String, times: Schema.Number }),
    ),
    orders: Schema.Array(
      Schema.Struct({
        steps: Schema.Array(Schema.String),
        days: Schema.Number,
        times: Schema.Number,
      }),
    ),
  }),
);
export type Memory = ReturnType<typeof Memory>;
export const readMemory = async () => Memory(await ask("/memory", 10_000));
export const addMemory = (layer: Layer, text: string) =>
  ask("/memory", 5_000, { layer, text, source: "Anh tự ghi trong T3" });
export const editMemory = (id: string, layer: Layer, text: string) =>
  ask("/memory", 5_000, { id, layer, text });
/** One memory, or one skill with all its versions. */
export const forget = (id: string) => ask("/memory/forget", 5_000, { id });

const Answer = decode(Schema.Struct({ isApproved: Schema.Boolean }));
/** False when he said no, or did not answer in time. */
export const approveSkill = async (id: string, version: number) =>
  Answer(await ask("/skills/approve", APPROVAL_TIMEOUT_MS, { id, version })).isApproved;
export const trustSkill = async (id: string) =>
  Answer(await ask("/skills/trust", APPROVAL_TIMEOUT_MS, { id })).isApproved;
export const rollBackSkill = (id: string, version: number) =>
  ask("/skills/rollback", 5_000, { id, version });
export const refuseSuggestion = (steps: ReadonlyArray<Step>) => ask("/skills/refuse", 5_000, steps);
export const proposeSkill = (name: string, phrase: string, steps: ReadonlyArray<Step>) =>
  ask("/skills/propose", 5_000, {
    name,
    phrases: [phrase],
    steps,
    source: "Việc anh hay nhờ, chọn trong T3",
  });

const Watching = decode(
  Schema.Struct({
    apps: Schema.Array(Schema.String),
    titles: Schema.Boolean,
    keys: Schema.Boolean,
    clicks: Schema.Boolean,
    isPermitted: Schema.Boolean,
    isPaused: Schema.Boolean,
    keptDays: Schema.Number,
    names: Schema.Record(Schema.String, Schema.String),
    /** Apps that are open now. */
    open: Schema.Array(Schema.String),
  }),
);
export type Watching = ReturnType<typeof Watching>;
export type WatchChoice = Pick<Watching, "apps" | "titles" | "keys" | "clicks">;
export const readWatching = async () => Watching(await ask("/watching", 10_000));
/** Watching less is done at once. Watching more asks him on screen; false when he said no. */
export const changeWatching = async ({ apps, titles, keys, clicks }: WatchChoice) =>
  Answer(await ask("/watching", APPROVAL_TIMEOUT_MS, { apps, titles, keys, clicks })).isApproved;
export const askWatchingPermission = () => ask("/watching/permission", 5_000, {});

export type RecordKind = "seen" | "actions";
const Records = decode(
  Schema.Struct({
    days: Schema.Array(Schema.Struct({ day: Schema.String, count: Schema.Number })),
    day: Schema.String,
    items: Schema.Array(
      Schema.Struct({
        id: Schema.String,
        at: Schema.String,
        kind: Schema.String,
        /** What was seen, and in which app. */
        app: Schema.optional(Schema.String),
        text: Schema.optional(Schema.String),
        /** What the assistant did, and whether it worked. */
        target: Schema.optional(Schema.String),
        isDone: Schema.optional(Schema.Boolean),
      }),
    ),
  }),
);
export type Records = ReturnType<typeof Records>;
export type RecordItem = Records["items"][number];
/** The newest day when none is given. */
export async function readRecords(of: RecordKind, day?: string): Promise<Records> {
  const records = Records(await ask(`/records?of=${of}${day ? `&day=${day}` : ""}`, 10_000));
  // The day may have been emptied since. He then sees the newest one that is left.
  if (day && records.items.length === 0 && records.days.length > 0) return readRecords(of);
  // Lines of one second can be equal. They count as one here, and are deleted together.
  const seen = new Set<string>();
  const items = records.items.filter(({ id }) => !seen.has(id) && seen.add(id));
  return { ...records, items };
}
export const forgetRecords = (
  of: RecordKind,
  what: { readonly day: string; readonly id?: string } | { readonly all: true },
) => ask("/records/forget", 10_000, { of, ...what });

const Measures = decode(
  Schema.Struct({
    days: Schema.Number,
    kinds: Schema.Record(
      Schema.String,
      Schema.Struct({
        count: Schema.Number,
        successRate: Schema.Number,
        medianMs: Schema.Number,
        p95Ms: Schema.Number,
        medianWaitedMs: Schema.optional(Schema.Number),
      }),
    ),
    memory: Schema.Struct({
      items: Schema.Number,
      corrected: Schema.Number,
      correctedAgain: Schema.Number,
    }),
  }),
);
export type Measures = ReturnType<typeof Measures>;
export const readMeasures = async (days: number) =>
  Measures(await ask(`/measures?days=${days}`, 10_000));
