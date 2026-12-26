import type { SpeechCustomWords } from "@t3tools/contracts";
import { resolveSpeechVocabulary } from "@t3tools/shared/speech";

import { MESSAGE_APPS } from "../../workspace/messages.logic";
import { APPS } from "../../workspace/workspace.logic";

/** Names he says to the assistant, with the ways the speech model has written them down. */
const VOCABULARY: SpeechCustomWords = [
  { term: "YouTube", aliases: ["du túp", "diu túp", "yu túp", "youtobe"] },
  { term: "Safari", aliases: ["severy", "sa pha ri", "xa pha ri", "sa fa ri"] },
  { term: "Chrome", aliases: ["crôm", "chrom", "cờ rôm"] },
  { term: "trình duyệt", aliases: ["trình diệt", "trình duyệc"] },
  { term: "workspace", aliases: ["work space", "uốc sờ pây"] },
  { term: "OpenDive", aliases: ["open dive"] },
  // One letter, such as "X", would claim every letter he spells.
  ...[...Object.values(APPS), ...Object.values(MESSAGE_APPS)]
    .filter(({ name }) => name.length > 2)
    .map(({ name }) => ({ term: name, aliases: [] })),
];

/** His own words first. A spelling listed twice gets the whole recording refused, so each goes once. */
export const wordsToListenFor = (personal: SpeechCustomWords): SpeechCustomWords =>
  resolveSpeechVocabulary({ project: personal, personal: VOCABULARY }).speechCustomWords;
