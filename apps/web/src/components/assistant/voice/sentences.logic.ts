/** Cuts an answer into sentences that can be read while the rest is still being written. */

/** A first sentence longer than this is cut at a comma, so that the voice starts sooner. */
const LONG_FIRST = 70;

/** Takes out what is for the screen only: command lines, links and Markdown. */
export const speakable = (text: string) =>
  text
    // A line that starts with "[" is a command such as `[mở: news ai]`, whole or half written.
    .replace(/^[ \t]*\[[^\n]*$/gmu, "")
    .replace(/```[\s\S]*?(```|$)/g, " ")
    .replace(/\[([^\]\n]*)\]\([^)\n]*\)/g, "$1")
    .replace(/https?:\/\/\S+/g, "")
    .replace(/^[ \t]*(#{1,6}|[-*+>]|\d+\.)[ \t]+/gmu, "")
    .replace(/[*_`|]+/g, "");

/**
 * The sentences of an answer. While it is still being written the last, unfinished one is held
 * back. Sentences already returned do not change as the answer grows.
 */
export function sentencesOf(answer: string, isDone: boolean): ReadonlyArray<string> {
  const text = speakable(answer);
  const found: string[] = [];
  const end = /[.!?…]+(?=\s)|\n+/g;
  let start = 0;
  for (let match = end.exec(text); match; match = end.exec(text)) {
    const sentence = text.slice(start, match.index + match[0].length).trim();
    start = match.index + match[0].length;
    if (/[\p{L}\p{N}]/u.test(sentence)) found.push(sentence);
  }
  const rest = text.slice(start).trim();
  if (isDone && /[\p{L}\p{N}]/u.test(rest)) found.push(rest);

  const first = found[0] ?? rest;
  const comma = first.indexOf(", ", LONG_FIRST / 2);
  if (first.length > LONG_FIRST && comma > 0 && comma < LONG_FIRST * 1.5) {
    const head = first.slice(0, comma + 1);
    const tail = first.slice(comma + 2);
    return found.length === 0 ? [head] : [head, tail, ...found.slice(1)];
  }
  return found;
}

/** Said the moment a question goes to the assistant, so that he knows it was heard. */
export const ACK = "Dạ.";
/** The answer after `ACK`, whose own "Dạ" would be the second one. */
export function afterAck(sentences: ReadonlyArray<string>): ReadonlyArray<string> {
  const [first, ...others] = sentences;
  if (first === undefined) return [ACK];
  const rest = first.normalize("NFC").replace(/^dạ(?: vâng)?(?: ạ)?\s*(?:[,.!…]+\s*|$)/iu, "");
  return rest === ""
    ? [ACK, ...others]
    : [ACK, rest.charAt(0).toUpperCase() + rest.slice(1), ...others];
}

const hours = (hour: string, minute: string | undefined) =>
  `${Number(hour)} giờ${minute && minute !== "00" ? ` ${minute}` : ""}`;

/** Writes times, dates and signs the way they are said in Vietnamese. */
export const sayInVietnamese = (text: string) =>
  text
    .replace(
      /(?<![\d:])([01]?\d|2[0-3])[:h]([0-5]\d)(?![\d:])/g,
      (_, hour: string, minute: string) => hours(hour, minute),
    )
    .replace(/(?<![\p{L}\d])([01]?\d|2[0-3])h(?![\p{L}\d])/gu, (_, hour: string) => `${hour} giờ`)
    .replace(
      /(ngày\s+)?(?<![\d/])(0?[1-9]|[12]\d|3[01])\/(0?[1-9]|1[0-2])(\/(\d{4}))?(?![\d/])/giu,
      (all: string, lead: string | undefined, day: string, month: string, _, year?: string) =>
        lead || year
          ? `ngày ${Number(day)} tháng ${Number(month)}${year ? ` năm ${year}` : ""}`
          : all,
    )
    .replace(/\s*[–—]\s*/g, ", ")
    .replace(/(\d)\s*-\s*(\d)/g, "$1 đến $2")
    .replace(/(\d)\s*%/g, "$1 phần trăm")
    .replace(/\s&\s/g, " và ")
    .replace(/\s+/g, " ")
    .trim();
