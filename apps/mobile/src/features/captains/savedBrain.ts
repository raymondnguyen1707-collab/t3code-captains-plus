import { Atom } from "effect/reactivity";

import { writeFileAtomically } from "../../lib/atomic-file";
import { appAtomRegistry } from "../../state/atom-registry";
import { makeSavedBrainStore, type SavedBrain } from "./savedBrainStore";

/** The copy on the phone. Undefined until its file was read, null when there is none. */
export const savedBrainAtom = Atom.make<SavedBrain | null | undefined>(undefined).pipe(
  Atom.keepAlive,
);

async function savedFile() {
  const { File, Paths } = await import("expo-file-system");
  return new File(Paths.document, "captains-brain.txt");
}

export const savedBrain = makeSavedBrainStore({
  memory: {
    get: () => appAtomRegistry.get(savedBrainAtom),
    set: (saved) => appAtomRegistry.set(savedBrainAtom, saved),
  },
  phone: {
    read: async () => {
      const file = await savedFile();
      return file.exists ? file.text() : null;
    },
    write: async (text) => writeFileAtomically(await savedFile(), text),
  },
});
