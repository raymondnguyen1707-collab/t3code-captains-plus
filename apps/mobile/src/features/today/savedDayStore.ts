import { doneWith, parseSaved, type Saved, type Tick, withoutTicks } from "./savedDay.logic";

type Place = Pick<Tick, "environmentId" | "cwd" | "day">;

/** Keeps the saved day on the phone and hands its ticks to the Mac. */
export function makeSavedDayStore(options: {
  readonly memory: { readonly get: () => Saved; readonly set: (saved: Saved) => void };
  readonly phone: {
    /** Null when nothing was written yet. */
    readonly read: () => Promise<string | null>;
    readonly write: (text: string) => Promise<void>;
  };
  readonly mac: {
    /** The list as it is on the Mac now, or null when the Mac does not say. */
    readonly readDone: (place: Place) => Promise<ReadonlyArray<string> | null>;
    readonly writeDone: (place: Place, done: ReadonlyArray<string>) => Promise<boolean>;
  };
}) {
  const { memory, phone, mac } = options;

  let loading: Promise<void> | undefined;
  /** A read that fails is tried again later, and nothing is written over the file until one works. */
  const load = (): Promise<void> => {
    loading ??= phone.read().then(
      (text) => {
        if (text !== null) memory.set(parseSaved(text));
      },
      (error: unknown) => {
        loading = undefined;
        throw error;
      },
    );
    return loading;
  };

  let writing: Promise<void> = Promise.resolve();
  /** Shows the change at once and writes it down after the changes before it. */
  const change = async (next: (saved: Saved) => Saved): Promise<void> => {
    await load();
    const before = memory.get();
    const after = next(before);
    if (after === before) return;
    memory.set(after);
    const written = writing.then(() => phone.write(JSON.stringify(after)));
    writing = written.catch(() => undefined);
    return written;
  };

  /** Puts one day's ticks into the list on the Mac, whose own ticks stay. */
  const sendDay = async (place: Place, ticks: ReadonlyArray<Tick>) => {
    const done = await mac.readDone(place);
    if (done === null || !(await mac.writeDone(place, doneWith(done, ticks)))) return;
    // Reading it back first keeps the row from jumping to its old state for a moment.
    await mac.readDone(place);
    await change((saved) => withoutTicks(saved, ticks));
  };

  let sending: Promise<void> | null = null;
  /** Sends what waits to the Macs that are connected. A tick that does not arrive stays for next time. */
  const send = (connected: ReadonlyArray<string>): Promise<void> => {
    sending ??= (async () => {
      await load();
      const tried = new Set<Tick>();
      for (;;) {
        const waiting = memory
          .get()
          .ticks.filter((tick) => !tried.has(tick) && connected.includes(tick.environmentId));
        const first = waiting[0];
        if (first === undefined) return;
        const ticks = waiting.filter(
          ({ environmentId, cwd, day }) =>
            environmentId === first.environmentId && cwd === first.cwd && day === first.day,
        );
        for (const tick of ticks) tried.add(tick);
        await sendDay(first, ticks);
      }
    })().finally(() => {
      sending = null;
    });
    return sending;
  };
  return { load, change, send };
}
