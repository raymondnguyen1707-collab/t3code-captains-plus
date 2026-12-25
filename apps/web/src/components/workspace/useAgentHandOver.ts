/* oxlint-disable t3code/no-untranslated-copy -- This page belongs to a personal fork and is Vietnamese by design. */
import type { ScopedThreadRef } from "@t3tools/contracts";

import { openUrlInPreview } from "~/browser/openFileInPreview";
import { useComposerDraftStore } from "../../composerDraftStore";
import { useHandleNewThread } from "../../hooks/useHandleNewThread";
import { previewEnvironment } from "../../state/preview";
import { useAtomCommand } from "../../state/use-atom-command";
import { toastManager } from "../ui/toast";
import { open } from "./workspaceStore";

const briefOf = (title: string, url: string) => `Trang đang mở: ${title} (${url})\n`;

/**
 * Gives the page of a panel to an agent. A thread gets the page in its own browser, where its
 * agent can read and use it with the same sign-in, and the address in its composer.
 */
export function useAgentHandOver() {
  const openPreview = useAtomCommand(previewEnvironment.open, { reportFailure: false });
  const { defaultProjectRef, handleNewThread } = useHandleNewThread();
  return {
    toThread: async (threadRef: ScopedThreadRef, page: { title: string; url: string }) => {
      const drafts = useComposerDraftStore.getState();
      const written = drafts.getComposerDraft(threadRef)?.prompt ?? "";
      const brief = briefOf(page.title, page.url);
      if (!written.includes(page.url))
        drafts.setPrompt(threadRef, written === "" ? brief : `${written.trimEnd()}\n\n${brief}`);
      open({ kind: "thread", ...threadRef });
      const result = await openUrlInPreview({
        threadRef,
        url: page.url,
        openPreview,
        background: true,
      });
      if (result._tag === "Failure")
        toastManager.add({
          type: "error",
          title: "Chưa mở được trang trong trình duyệt của thread",
          description: "Địa chỉ trang vẫn có trong ô nhập. Agent có thể tự mở.",
        });
    },
    /** Null without a project to start in. The workspace takes the new chat into a panel. */
    toNewThread: defaultProjectRef
      ? (page: { title: string; url: string }) =>
          handleNewThread(defaultProjectRef, { prompt: briefOf(page.title, page.url) })
      : null,
  };
}
