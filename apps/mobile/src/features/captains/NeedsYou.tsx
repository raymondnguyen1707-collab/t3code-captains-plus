/* oxlint-disable t3code/no-untranslated-copy -- This belongs to a personal fork and is Vietnamese by design. */
import { useAtomValue } from "@effect/atom-react";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import { isAtomCommandInterrupted } from "@t3tools/client-runtime/state/runtime";
import { AuthOrchestrationOperateScope, type ScopedThreadRef } from "@t3tools/contracts";
import { useState } from "react";
import { Pressable, View } from "react-native";
import Animated, { FadeInDown, FadeOutUp } from "react-native-reanimated";

import { useEnvironmentScope } from "../../state/session";
import { environmentThreadDetails, threadEnvironment } from "../../state/threads";
import { useAtomCommand } from "../../state/use-atom-command";
import { agentKeyOf, type Choice, choiceOf, doingText, slideTextOf } from "./agents.logic";
import { MOTION } from "./light";
import { Action, Card, Glyph, SlideToApprove, tap, useLight, Words } from "./parts";
import { Bot, botOf } from "./Scene";

export interface Ask {
  /** Text to slide on, or null when he must open the thread to see it all. */
  readonly text: string | null;
  /** A question he can answer right here. */
  readonly choice: Choice | null;
  readonly isBusy: boolean;
  readonly hasFailed: boolean;
  readonly approve: () => void;
  readonly answer: (answer: string) => void;
}
/** The question a thread waits on. */
export function useAsk(thread: EnvironmentThreadShell): Ask {
  const ref: ScopedThreadRef = { environmentId: thread.environmentId, threadId: thread.id };
  const pending = useAtomValue(environmentThreadDetails.pendingRequestsAtom(ref));
  const approval = pending?.approvals[0];
  const input = approval ? undefined : pending?.userInputs[0];
  const mayAnswer = useEnvironmentScope(thread.environmentId, AuthOrchestrationOperateScope);
  const respond = useAtomCommand(threadEnvironment.respondToApproval, { reportFailure: false });
  const reply = useAtomCommand(threadEnvironment.respondToUserInput, { reportFailure: false });
  const [sent, setSent] = useState<{ readonly id: string; readonly hasFailed: boolean } | null>(
    null,
  );
  const requestId = (approval ?? input)?.requestId;
  const own = sent !== null && sent.id === requestId ? sent : null;
  const isBusy = own !== null && !own.hasFailed;
  const choice = input && mayAnswer ? choiceOf(input) : null;
  const settle = async (id: string, result: ReturnType<typeof respond | typeof reply>) => {
    setSent({ id, hasFailed: false });
    const done = await result;
    if (done._tag === "Failure" && !isAtomCommandInterrupted(done))
      setSent({ id, hasFailed: true });
  };
  return {
    text: approval && mayAnswer ? slideTextOf(approval) : null,
    choice,
    isBusy,
    hasFailed: own?.hasFailed === true,
    approve: () => {
      if (!approval || !mayAnswer || isBusy) return;
      const id = approval.requestId;
      void settle(
        id,
        respond({
          environmentId: ref.environmentId,
          input: { threadId: ref.threadId, requestId: id, decision: "accept" },
        }),
      );
    },
    answer: (answer) => {
      if (!input || !choice || isBusy) return;
      const id = input.requestId;
      void settle(
        id,
        reply({
          environmentId: ref.environmentId,
          input: {
            threadId: ref.threadId,
            requestId: id,
            answers: { [choice.questionId]: answer },
          },
        }),
      );
    },
  };
}

/** The threads that wait for him as a stack of cards, the first one ready to answer. */
export function NeedsYouDeck(props: {
  readonly threads: ReadonlyArray<EnvironmentThreadShell>;
  readonly now: Date;
  readonly onOpen: (thread: EnvironmentThreadShell) => void;
}) {
  const [first] = props.threads;
  if (!first) return null;
  return (
    <View style={{ paddingTop: Math.min(2, props.threads.length - 1) * 11 }}>
      <Behind count={props.threads.length - 1} />
      <Animated.View
        key={agentKeyOf(first)}
        entering={FadeInDown.duration(MOTION.move)}
        exiting={FadeOutUp.duration(MOTION.flip)}
      >
        <FirstCard thread={first} now={props.now} onOpen={() => props.onOpen(first)} />
      </Animated.View>
    </View>
  );
}

function Behind({ count }: { readonly count: number }) {
  return (
    <>
      {[2, 1].map((depth) =>
        count >= depth ? (
          <Card
            key={depth}
            pointerEvents="none"
            style={{
              position: "absolute",
              left: depth * 18,
              right: depth * 18,
              top: (Math.min(2, count) - depth) * 11,
              height: 80,
              opacity: depth === 2 ? 0.45 : 0.75,
            }}
          />
        ) : null,
      )}
    </>
  );
}

function FirstCard(props: {
  readonly thread: EnvironmentThreadShell;
  readonly now: Date;
  readonly onOpen: () => void;
}) {
  const { thread, now, onOpen } = props;
  const ask = useAsk(thread);
  return (
    <AskCard
      bot={botOf(thread)}
      title={thread.title}
      detail={ask.text ?? ask.choice?.question ?? doingText(thread, "waiting", now)}
      ask={ask}
      onOpen={onOpen}
    />
  );
}

/** Words and controls only, so the design can be looked at without a server. */
export function AskCard(props: {
  /** Left out where the bot already stands on the stage above. */
  readonly bot?: { readonly rows: ReadonlyArray<string>; readonly color: string };
  readonly title: string;
  readonly detail: string;
  readonly ask: Ask;
  readonly onOpen: () => void;
}) {
  const { hour } = useLight();
  const { bot, title, detail, ask, onOpen } = props;
  return (
    <Card>
      <View style={{ flexDirection: "row", gap: 14, minHeight: bot ? 76 : 0 }}>
        {bot ? (
          <Bot
            bot={bot}
            unit={4.7}
            mood="attention"
            hour={hour}
            style={{ width: 80, height: 92, marginTop: -20 }}
          />
        ) : null}
        <View style={{ flex: 1 }}>
          <Words kind="small" tone="muted" numberOfLines={1}>
            {title}
          </Words>
          <Words kind="strong" style={{ fontSize: 18, lineHeight: 23, marginTop: 2 }}>
            {detail}
          </Words>
        </View>
      </View>
      {ask.hasFailed ? (
        <Words kind="small" tone="sun" accessibilityRole="alert" style={{ marginTop: 6 }}>
          Chưa gửi được tới máy Mac. Anh thử lại giúp em ạ.
        </Words>
      ) : null}
      <View style={{ marginTop: 14, gap: 8 }}>
        {ask.choice ? (
          <Choices key={ask.choice.question} choice={ask.choice} ask={ask} onOpen={onOpen} />
        ) : ask.text === null ? (
          <Action label="Xem và trả lời" tone="sun" onPress={onOpen} />
        ) : (
          <>
            <SlideToApprove label="Trượt để duyệt" isBusy={ask.isBusy} onApprove={ask.approve} />
            <Action label="Mở cuộc trò chuyện" onPress={onOpen} style={{ minHeight: 44 }} />
          </>
        )}
      </View>
    </Card>
  );
}

/** Tap one, then send. Two steps, so a brush of the thumb never answers for him. */
function Choices(props: {
  readonly choice: Choice;
  readonly ask: Ask;
  readonly onOpen: () => void;
}) {
  const { palette } = useLight();
  const { choice, ask, onOpen } = props;
  const [picked, setPicked] = useState<string | null>(null);
  return (
    <View accessibilityRole="radiogroup" style={{ gap: 8 }}>
      {choice.options.map(({ answer, label, detail }) => {
        const isPicked = answer === picked;
        const color = isPicked ? palette.bg : palette.ink;
        return (
          <Pressable
            key={answer}
            accessibilityRole="radio"
            accessibilityLabel={detail ? `${label}. ${detail}` : label}
            accessibilityState={{ checked: isPicked, disabled: ask.isBusy }}
            disabled={ask.isBusy}
            onPress={() => {
              tap("selection");
              setPicked(answer);
            }}
            style={({ pressed }) => ({
              flexDirection: "row",
              alignItems: "center",
              gap: 12,
              minHeight: 50,
              paddingVertical: 10,
              paddingHorizontal: 16,
              borderRadius: 20,
              borderCurve: "continuous",
              backgroundColor: isPicked ? palette.ink : palette.fill,
              opacity: pressed ? 0.75 : 1,
            })}
          >
            <View style={{ flex: 1 }}>
              <Words style={{ color, fontWeight: "600" }}>{label}</Words>
              {detail ? (
                <Words kind="small" style={{ color, opacity: 0.72 }}>
                  {detail}
                </Words>
              ) : null}
            </View>
            {isPicked ? <Glyph name="check" size={20} weight={2.4} color={color} /> : null}
          </Pressable>
        );
      })}
      <View style={{ flexDirection: "row", gap: 8, marginTop: 4 }}>
        <Action
          label={ask.isBusy ? "Đang gửi" : "Gửi câu trả lời"}
          tone="sun"
          isDisabled={picked === null || ask.isBusy}
          onPress={() => {
            if (picked !== null) ask.answer(picked);
          }}
          style={{ flex: 1 }}
        />
        <Action label="Ý khác" onPress={onOpen} />
      </View>
    </View>
  );
}
