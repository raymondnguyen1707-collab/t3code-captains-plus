import type { OrchestrationV2ProjectedTurnItem } from "@t3tools/contracts";

import { withoutCommands } from "../assistant/assistant.logic";

/**
 * T3 sends the answer to the window a paragraph at a time, so the first sentence has to stand
 * alone to be read while the rest is still being written.
 */
const READ_ALOUD = "[đọc to: câu đầu thật ngắn, đứng riêng một đoạn]";
const ONLY_DO =
  "[không đọc to: làm luôn, không trả lời, không hỏi lại; không làm được thì viết đúng một dòng ngắn]";

/** So that the same sentence needs no turn the next time. The window keeps it, not the assistant. */
const TEACH =
  "[câu này là lệnh mở, đóng hay thao tác trên máy, lần sau nói lại vẫn làm y như vậy: viết thêm một dòng `[nhớ: <lệnh đủ ý>]` trước dòng `[máy: …]` nếu có. App ghi đúng tên: `[nhớ: mở Safari]`. Trang web ghi địa chỉ: `[nhớ: mở https://claude.ai]`. Tên bị chép sai mà em hiểu ra và làm theo thì vẫn viết, với tên đúng. Câu hỏi, câu phụ thuộc câu trước hay trang đang mở thì không viết]";

/** His words, how they came, and what is on screen, so "note này" means something to the assistant. */
export const askMessage = (words: string, isSpoken: boolean, context: string, isRead = true) =>
  [
    `[${isSpoken ? "nói" : "gõ"}] ${words}`,
    context,
    ...(isSpoken ? [isRead ? READ_ALOUD : ONLY_DO, TEACH] : []),
  ].join("\n");

type Item = Pick<OrchestrationV2ProjectedTurnItem, "item">;

/** The final answer to a sent message, or null while there is none. Progress notes are not answers. */
export function answerTo(items: ReadonlyArray<Item>, messageId: string): string | null {
  const asked = items.findIndex(
    ({ item }) => item.type === "user_message" && item.messageId === messageId,
  );
  if (asked === -1) return null;
  let answer: string | null = null;
  for (const { item } of items.slice(asked + 1)) {
    if (item.type !== "assistant_message" || item.phase === "commentary") continue;
    answer = item.streaming ? null : withoutCommands(item.text) || answer;
  }
  return answer;
}

/**
 * What to show of a run that ended with no answer. One that failed or was stopped ends too. Claude
 * does not mark its progress notes, so what such a run wrote is never taken for its answer.
 */
export const noteWithoutAnswer = (status: string | undefined, said: ReadonlyArray<string>) =>
  status !== "completed"
    ? "Chưa xong: lượt này dừng giữa chừng. Anh mở thread xem giúp em ạ."
    : said.length > 0
      ? "Xong rồi ạ."
      : "Lượt này dừng mà em chưa trả lời được. Anh mở thread xem giúp em ạ.";

/** The model did not answer and T3 is asking it again, which can take a minute. */
export function isRetrying(items: ReadonlyArray<Item>, messageId: string): boolean {
  const asked = items.findIndex(
    ({ item }) => item.type === "user_message" && item.messageId === messageId,
  );
  return (
    asked !== -1 &&
    items.slice(asked + 1).some(({ item }) => item.type === "error" && item.status === "running")
  );
}

/** Every finished message since the question, progress notes too. Screens open from these at once. */
export function saidSince(items: ReadonlyArray<Item>, messageId: string): ReadonlyArray<string> {
  const asked = items.findIndex(
    ({ item }) => item.type === "user_message" && item.messageId === messageId,
  );
  return asked === -1
    ? []
    : items
        .slice(asked + 1)
        .flatMap(({ item }) =>
          item.type === "assistant_message" && !item.streaming ? [item.text] : [],
        );
}

/** Everything the assistant did since a message, as raw text. */
export function workAfter(items: ReadonlyArray<Item>, messageId: string): string {
  const asked = items.findIndex(
    ({ item }) => item.type === "user_message" && item.messageId === messageId,
  );
  return asked === -1 ? "" : JSON.stringify(items.slice(asked + 1).map(({ item }) => item));
}

/**
 * The words written for a question so far, unfinished ones too. A finished message ends with a
 * new line, so that its last sentence can be read while the assistant goes on working.
 */
export function writtenAfter(items: ReadonlyArray<Item>, messageId: string): string {
  const asked = items.findIndex(
    ({ item }) => item.type === "user_message" && item.messageId === messageId,
  );
  if (asked === -1) return "";
  return items
    .slice(asked + 1)
    .flatMap(({ item }) =>
      item.type === "assistant_message" && item.phase !== "commentary"
        ? [item.streaming ? item.text : `${item.text}\n`]
        : [],
    )
    .join("");
}
