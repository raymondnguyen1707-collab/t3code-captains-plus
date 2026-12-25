/* oxlint-disable t3code/no-untranslated-copy -- This belongs to a personal fork and is Vietnamese by design. */
import { thrownErrorMessage } from "@t3tools/client-runtime/errors";
import {
  type AtomCommandResult,
  isAtomCommandInterrupted,
  squashAtomCommandFailure,
} from "@t3tools/client-runtime/state/runtime";
import {
  buildPendingUserInputAnswers,
  type PendingUserInputDraftAnswer,
} from "@t3tools/client-runtime/state/pending-user-input";
import type { ThreadPendingApproval } from "@t3tools/client-runtime/state/thread-requests";
import type { ProviderApprovalOption, ScopedThreadRef } from "@t3tools/contracts";
import { useMessages } from "gt-react";
import { useState } from "react";

import { threadEnvironment } from "../../state/threads";
import { useOrchestrationCommand } from "../../state/use-orchestration-command";
import { ApprovalText } from "../chat/ApprovalText";
import { ComposerPendingApprovalActions } from "../chat/ComposerPendingApprovalActions";
import { PushHooksApprovalDetails } from "../chat/PushHooksApprovalDetails";
import { stackedThreadToast } from "../ui/toastHelpers";
import { toastManager } from "../ui/toast";
import type { quickQuestion } from "./monitor.logic";

const QUIET = { reportFailure: false } as const;

/** Answers to what an agent asks. Each returns true when it landed; a failure shows a toast. */
export function useRequestCommands() {
  const m = useMessages();
  const approve = useOrchestrationCommand(threadEnvironment.respondToApproval, QUIET);
  const answer = useOrchestrationCommand(threadEnvironment.respondToUserInput, QUIET);
  const landed = (title: string, result: AtomCommandResult<unknown, unknown>) => {
    if (result._tag === "Success") return true;
    if (!isAtomCommandInterrupted(result))
      toastManager.add(
        stackedThreadToast({
          type: "error",
          title,
          description:
            thrownErrorMessage(squashAtomCommandFailure(result), m) ??
            "Kiểm tra kết nối tới máy đó rồi thử lại.",
        }),
      );
    return false;
  };
  return {
    landed,
    approve: async (input: Parameters<typeof approve>[0]) =>
      landed("Chưa gửi được quyết định", await approve(input)),
    answerQuick: async (
      ref: ScopedThreadRef,
      { request, question }: NonNullable<ReturnType<typeof quickQuestion>>,
      value: PendingUserInputDraftAnswer,
    ) => {
      const answers = buildPendingUserInputAnswers([question], { [question.id]: value });
      if (answers === null) return false;
      return landed(
        "Chưa gửi được câu trả lời",
        await answer({
          environmentId: ref.environmentId,
          input: { threadId: ref.threadId, requestId: request.requestId, answers },
        }),
      );
    },
  };
}

const APPROVAL_OPTIONS: ReadonlyArray<ProviderApprovalOption> = [
  { decision: "accept", label: "Duyệt" },
  { decision: "decline", label: "Từ chối" },
  { decision: "acceptForSession", label: "Luôn cho phép trong phiên này" },
  { decision: "cancel", label: "Hủy yêu cầu" },
];

export function Approval(props: {
  readonly thread: ScopedThreadRef;
  readonly approval: ThreadPendingApproval;
  /** The subagent that asks, when it is not the row's own agent. */
  readonly from?: string;
  readonly commands: Pick<ReturnType<typeof useRequestCommands>, "approve">;
}) {
  const { approval, thread } = props;
  const [isResponding, setIsResponding] = useState(false);
  const isLive = approval.responseCapability === "live";
  return (
    <div className="mt-1">
      <p>{props.from ? `${props.from} xin phép:` : "Xin phép:"}</p>
      <div className="mt-1.5 text-xs">
        {approval.pushHooks ? (
          <PushHooksApprovalDetails pushHooks={approval.pushHooks} />
        ) : (
          <ApprovalText text={approval.detail || approval.requestKind} />
        )}
      </div>
      {approval.appName || approval.reason ? (
        <p className="mt-1 text-muted-foreground text-xs">
          {[approval.appName, approval.reason].filter(Boolean).join(" · ")}
        </p>
      ) : null}
      {isLive ? null : (
        <p className="mt-1 text-warning-foreground text-xs">
          Agent đã ngắt, không nhận được quyết định nữa. Mở thread để chạy lại.
        </p>
      )}
      <div className="mt-2 flex flex-wrap gap-2">
        <ComposerPendingApprovalActions
          environmentId={thread.environmentId}
          requestId={approval.requestId}
          isResponding={isResponding}
          canRespond={isLive}
          options={approval.options ?? APPROVAL_OPTIONS}
          onRespondToApproval={async (requestId, decision) => {
            setIsResponding(true);
            await props.commands.approve({
              environmentId: thread.environmentId,
              input: { threadId: thread.threadId, requestId, decision },
            });
            setIsResponding(false);
          }}
        />
      </div>
    </div>
  );
}
