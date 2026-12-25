import { runAtomCommand } from "@t3tools/client-runtime/state/runtime";
import * as Effect from "effect/Effect";
import { Atom, AtomRegistry } from "effect/reactivity";

import { writeFileAtomically } from "../../lib/atomic-file";
import { appAtomRegistry } from "../../state/atom-registry";
import { projectEnvironment } from "../../state/projects";
import { doneFileAtom, doneIn } from "./dayFiles";
import { NOTHING_SAVED, type Saved } from "./savedDay.logic";
import { makeSavedDayStore } from "./savedDayStore";

/** The saved day and the ticks the Mac does not have yet. */
export const savedDayAtom = Atom.make<Saved>(NOTHING_SAVED).pipe(Atom.keepAlive);

/** Outside the client cache, so clearing cached data keeps ticks that were not sent. */
async function savedFile() {
  const { File, Paths } = await import("expo-file-system");
  return new File(Paths.document, "captains-day.json");
}

const ANSWER_MS = 15_000;

export const savedDay = makeSavedDayStore({
  memory: {
    get: () => appAtomRegistry.get(savedDayAtom),
    set: (saved) => appAtomRegistry.set(savedDayAtom, saved),
  },
  phone: {
    read: async () => {
      const file = await savedFile();
      return file.exists ? file.text() : null;
    },
    write: async (text) => writeFileAtomically(await savedFile(), text),
  },
  mac: {
    readDone: (place) => {
      const file = doneFileAtom(place, place.day);
      appAtomRegistry.refresh(file);
      return Effect.runPromise(
        AtomRegistry.getResult(appAtomRegistry, file, { suspendOnWaiting: true }).pipe(
          Effect.timeoutOption(ANSWER_MS),
          Effect.map((read) => (read._tag === "Some" ? (doneIn(read.value) ?? []) : null)),
          Effect.orElseSucceed(() => null),
        ),
      );
    },
    writeDone: async ({ environmentId, cwd, day }, done) => {
      const contents = `${JSON.stringify(done, null, 2)}\n`;
      const result = await runAtomCommand(
        appAtomRegistry,
        projectEnvironment.writeFile,
        { environmentId, input: { cwd, relativePath: `done/${day}.json`, contents } },
        { reportFailure: false },
      );
      return result._tag === "Success";
    },
  },
});
