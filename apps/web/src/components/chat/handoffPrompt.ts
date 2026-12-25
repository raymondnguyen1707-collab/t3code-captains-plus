/* oxlint-disable t3code/no-untranslated-copy -- This belongs to a personal fork and is Vietnamese by design. */
import type { ScopedThreadRef } from "@t3tools/contracts";

import { type ComposerThreadTarget, useComposerDraftStore } from "../../composerDraftStore";
import { toastManager } from "../ui/toast";

/** SESSION-ROTATE-2312: on a window near 1M tokens, plan a new session from 150k and start it from 200k. */
const PLAN_TOKENS = 150_000;
const ROTATE_TOKENS = 200_000;
const LARGE_WINDOW_TOKENS = 500_000;

export function contextTone(
  usedTokens: number,
  maxTokens: number | null,
  usedPercent: number | null,
): "error" | "warning" | null {
  const isLarge = maxTokens !== null && maxTokens >= LARGE_WINDOW_TOKENS;
  const percent = usedPercent ?? 0;
  if (percent >= 90 || (isLarge && usedTokens >= ROTATE_TOKENS)) return "error";
  if (percent >= 80 || (isLarge && usedTokens >= PLAN_TOKENS)) return "warning";
  return null;
}

const handoffPrompt = (threadId: ScopedThreadRef["threadId"]) =>
  `Bàn giao phiên này theo SESSION-ROTATE-2312 (thread ${threadId}): ghi phần đã chốt vào Brain, viết handoff gồm việc đã xong, việc còn lại, file đã đổi và điều chưa kiểm. Sau đó xoay sang phiên mới trong cùng thread bằng freshContext ở điểm an toàn gần nhất. Phiên mới đọc handoff rồi kiểm trạng thái repo thật.`;

/** Puts the request in the message box, after any draft. The user reads and sends it. */
export function draftHandoff(
  target: ComposerThreadTarget,
  threadId: ScopedThreadRef["threadId"],
): void {
  const store = useComposerDraftStore.getState();
  const draft = store.getComposerDraft(target)?.prompt ?? "";
  const prompt = handoffPrompt(threadId);
  if (!draft.includes(prompt))
    store.setPrompt(target, draft.trim() === "" ? prompt : `${draft.trimEnd()}\n\n${prompt}`);
  toastManager.add({
    type: "info",
    title: "Đã đặt lệnh bàn giao vào khung chat",
    description: "Anh đọc lại rồi bấm gửi.",
  });
}
