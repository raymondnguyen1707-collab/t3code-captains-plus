import { useAtomValue } from "@effect/atom-react";
import { EnvironmentId } from "@t3tools/contracts";
import { brainOf } from "@t3tools/shared/brainNotes";
import { drawnLinks, parsePhoneBrain, type PhoneBrain } from "@t3tools/shared/phoneBrain";
import { AsyncResult, Atom } from "effect/reactivity";
import { useEffect } from "react";

import { environmentCatalog } from "../../connection/catalog";
import { useServerConfigs } from "../../state/entities";
import { projectEnvironment } from "../../state/projects";
import { companionFolderAtom } from "../today/dayFiles";
import { placeOfNote } from "./note.logic";
import { savedBrain, savedBrainAtom } from "./savedBrain";

const readAtom = (environmentId: EnvironmentId, cwd: string, relativePath: string) =>
  projectEnvironment.readFile({ environmentId, input: { cwd, relativePath, allowMissing: true } });

interface ReadBrain {
  readonly root: string;
  readonly brain: ReturnType<typeof brainOf>;
  readonly positions: PhoneBrain["positions"];
  readonly drawn: ReadonlyArray<number>;
}
export interface OpenBrain extends ReadBrain {
  readonly environmentId: EnvironmentId;
  /** The file as the Mac wrote it. */
  readonly text: string;
  /** False for the copy on the phone. */
  readonly isLive: boolean;
  /** When this Brain was copied to the phone, or null when it was not. */
  readonly savedAt: number | null;
}
type BrainState =
  /** "reading" is the moment before the phone's own copy is known. */
  { readonly state: "reading" | "loading" | "missing" } | ({ readonly state: "open" } & OpenBrain);

let lastRead: { readonly text: string; readonly read: ReadBrain | null } | null = null;
/** The same text gives the same objects, so the cloud stays as he turned it when the Mac answers. */
function readBrain(text: string): ReadBrain | null {
  if (lastRead?.text === text) return lastRead.read;
  const written = parsePhoneBrain(text);
  const read = written && {
    root: written.root,
    brain: brainOf(written.version, written.notes, written.links),
    positions: written.positions,
    drawn: drawnLinks(written),
  };
  lastRead = { text, read };
  return read;
}

/** The first connected Mac that wrote its Brain for the phone, and until it answers the saved copy. */
const brainAtom = Atom.family((key: string) => {
  const environments = key.split("\n").filter(Boolean);
  return Atom.make((get): BrainState => {
    const saved = get(savedBrainAtom);
    let isLoading = environments.length === 0;
    for (const environment of environments) {
      const environmentId = EnvironmentId.make(environment);
      const cwd = get(companionFolderAtom(environmentId));
      if (cwd === null) continue;
      const file = get(readAtom(environmentId, cwd, "brain/graph.json"));
      if (file._tag === "Initial") isLoading = true;
      const answer = AsyncResult.getOrElse(file, () => null);
      if (answer === null || answer.exists === false || answer.truncated) continue;
      const text = answer.contents;
      const read = readBrain(text);
      if (read === null) continue;
      const isSaved = saved?.environmentId === environmentId && saved.text === text;
      const savedAt = isSaved ? saved.savedAt : null;
      return { state: "open", environmentId, text, isLive: true, savedAt, ...read };
    }
    const { isReady, entries } = get(environmentCatalog.catalogValueAtom);
    if (saved === undefined || !isReady) return { state: "reading" };
    // A Mac he removed from the app takes its Brain along.
    const read = saved !== null && entries.has(saved.environmentId) ? readBrain(saved.text) : null;
    if (saved !== null && read !== null) return { state: "open", isLive: false, ...saved, ...read };
    return { state: isLoading ? "loading" : "missing" };
  });
});

export function useBrain(): BrainState {
  const open = useAtomValue(brainAtom([...useServerConfigs().keys()].join("\n")));
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- reads the phone's own file once
  useEffect(() => {
    void savedBrain.load();
  }, []);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- copies the Mac's Brain to the phone for when the Mac is away
  useEffect(() => {
    if (open.state !== "open" || !open.isLive || open.savedAt !== null) return;
    void savedBrain.keep({
      environmentId: open.environmentId,
      savedAt: Date.now(),
      text: open.text,
    });
  }, [open]);
  return open;
}

const noteAtom = Atom.family((key: string) => {
  const [environment = "", root = "", path = ""] = key.split("\n");
  const { cwd, relativePath } = placeOfNote(root, path);
  const file = readAtom(EnvironmentId.make(environment), cwd, relativePath);
  return Atom.make((get): string | null | undefined => {
    const result = get(file);
    if (result._tag === "Initial") return undefined;
    const read = AsyncResult.getOrElse(result, () => null);
    return read === null || read.exists === false ? null : read.contents;
  });
});
/** A note's text. Undefined while it loads, null when the Mac cannot give it. */
export const useNoteText = ({ environmentId, root }: OpenBrain, path: string) =>
  useAtomValue(noteAtom([environmentId, root, path].join("\n")));
