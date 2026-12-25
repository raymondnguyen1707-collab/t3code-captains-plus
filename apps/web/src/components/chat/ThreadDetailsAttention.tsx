/* oxlint-disable t3code/no-untranslated-copy -- This belongs to a personal fork and is Vietnamese by design. */
import { useAtomValue } from "@effect/atom-react";
import type { ScopedThreadRef } from "@t3tools/contracts";
import { useState } from "react";

import { childThreadApprovalsAtom, environmentThreadDetails } from "../../state/threads";
import { quickQuestion } from "../observatory/monitor.logic";
import { Approval, useRequestCommands } from "../observatory/threadRequests";
import { Button } from "../ui/button";
import { ThreadDetailsSection } from "./ThreadDetailsSection";

/** What this thread and its subagents wait for the user to decide. Nothing shows while nothing waits. */
export function ThreadDetailsAttention({ threadRef }: { readonly threadRef: ScopedThreadRef }) {
  const commands = useRequestCommands();
  const [isSending, setIsSending] = useState(false);
  const requests = useAtomValue(environmentThreadDetails.pendingRequestsAtom(threadRef));
  const children = useAtomValue(childThreadApprovalsAtom(threadRef));
  const approvals = requests?.approvals ?? [];
  const inputs = requests?.userInputs ?? [];
  const count = approvals.length + children.length + inputs.length;
  if (count === 0) return null;

  const quick = quickQuestion(inputs);
  return (
    <ThreadDetailsSection
      headingId="thread-details-attention-heading"
      title="Cần anh"
      actions={
        <span className="px-2.5 font-medium text-2xs text-warning-foreground tabular-nums">
          {count}
        </span>
      }
    >
      <div className="flex flex-col gap-3 px-2.5 text-xs">
        {approvals.map((approval) => (
          <Approval
            key={approval.requestId}
            thread={threadRef}
            approval={approval}
            commands={commands}
          />
        ))}
        {children.map((child) => (
          <Approval
            key={child.approval.requestId}
            thread={child.thread}
            approval={child.approval}
            from={child.title}
            commands={commands}
          />
        ))}
        {inputs.map((input) => (
          <div key={input.requestId}>
            <p className="line-clamp-4 whitespace-pre-line break-words" dir="auto">
              {input.questions.map((question) => question.question).join("\n")}
            </p>
            {quick ? (
              <div className="mt-2 flex flex-wrap gap-2">
                {quick.question.options.map((option) => (
                  <Button
                    key={option.value ?? option.label}
                    size="xs"
                    variant="outline"
                    className="h-auto min-h-6 max-w-full whitespace-normal text-left"
                    title={option.description}
                    disabled={isSending}
                    onClick={async () => {
                      setIsSending(true);
                      await commands.answerQuick(threadRef, quick, {
                        selectedOptionValues: [option.value ?? option.label],
                      });
                      setIsSending(false);
                    }}
                  >
                    {option.label}
                  </Button>
                ))}
              </div>
            ) : (
              <p className="mt-1 text-muted-foreground text-xs">Trả lời trong khung chat.</p>
            )}
          </div>
        ))}
      </div>
    </ThreadDetailsSection>
  );
}
