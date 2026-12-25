import { useAtomValue } from "@effect/atom-react";
import { EnvironmentId } from "@t3tools/contracts";
import { Atom } from "effect/reactivity";

import { useServerConfigs } from "../../state/entities";
import { assistantThreadAtom } from "../today/dayFiles";

const firstAtom = Atom.family((key: string) =>
  Atom.make((get) => {
    for (const environment of key.split("\n").filter(Boolean)) {
      const environmentId = EnvironmentId.make(environment);
      const threadId = get(assistantThreadAtom(environmentId));
      if (threadId !== null) return { environmentId, threadId };
    }
    return null;
  }),
);
/** The assistant's thread on the first connected Mac that has one. */
export const useAssistant = () =>
  useAtomValue(firstAtom([...useServerConfigs().keys()].join("\n")));
