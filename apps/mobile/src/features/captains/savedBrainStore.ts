import { EnvironmentId } from "@t3tools/contracts";

/** The Brain as the Mac last gave it, with the file's own text. */
export interface SavedBrain {
  readonly environmentId: EnvironmentId;
  readonly savedAt: number;
  readonly text: string;
}

/** Two short lines before the text: half a megabyte of JSON inside JSON would be read twice. */
const HEAD = /^([^\n]+)\n(\d+)\n/u;
export function parseSavedBrain(file: string): SavedBrain | null {
  const head = HEAD.exec(file);
  return head === null
    ? null
    : {
        environmentId: EnvironmentId.make(head[1]!),
        savedAt: Number(head[2]),
        text: file.slice(head[0].length),
      };
}

/** Keeps the last Brain on the phone. Losing the copy costs nothing: the Mac gives it again. */
export function makeSavedBrainStore(options: {
  /** Undefined until the phone's file was read. */
  readonly memory: {
    readonly get: () => SavedBrain | null | undefined;
    readonly set: (saved: SavedBrain | null) => void;
  };
  readonly phone: {
    /** Null when nothing was written yet. */
    readonly read: () => Promise<string | null>;
    readonly write: (text: string) => Promise<void>;
  };
}) {
  const { memory, phone } = options;

  let loading: Promise<void> | undefined;
  /** A file that cannot be read now counts as none, and is tried again the next time. */
  const load = (): Promise<void> => {
    loading ??= phone.read().then(
      (file) => memory.set(file === null ? null : parseSavedBrain(file)),
      () => {
        loading = undefined;
        memory.set(memory.get() ?? null);
      },
    );
    return loading;
  };

  let last: Promise<void> = Promise.resolve();
  /** Writes only what is new. The copy in memory follows the file, so a write that failed is tried again. */
  const keep = (saved: SavedBrain): Promise<void> => {
    const { environmentId, savedAt, text } = saved;
    last = last
      .then(async () => {
        await load();
        const kept = memory.get();
        if (kept?.environmentId === environmentId && kept.text === text) return;
        await phone.write(`${environmentId}\n${savedAt}\n${text}`);
        memory.set(saved);
      })
      .catch(() => undefined);
    return last;
  };
  return { load, keep };
}
