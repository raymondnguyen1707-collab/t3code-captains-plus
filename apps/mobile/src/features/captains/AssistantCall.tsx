/* oxlint-disable t3code/no-untranslated-copy -- This belongs to a personal fork and is Vietnamese by design. */
import { useAtomValue } from "@effect/atom-react";
import { CommandId, MessageId, type ScopedThreadRef } from "@t3tools/contracts";
import { BlurView } from "expo-blur";
import { useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import Animated, {
  FadeIn,
  FadeInDown,
  type SharedValue,
  useAnimatedReaction,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { scheduleOnRN } from "react-native-worklets";

import { WindowOverlay } from "../../components/ui/WindowOverlay";
import { uuidv4 } from "../../lib/uuid";
import { enqueueThreadOutboxMessage } from "../../state/thread-outbox";
import { useThreadShell } from "../../state/entities";
import { environmentThreadDetails } from "../../state/threads";
import { useGlobalVoiceInput } from "../voice-input/VoiceInputProvider";
import { createVoiceInputTarget } from "../voice-input/voiceInputSession";
import { endOf, isUnfinished, replyTo } from "./call.logic";
import { MOTION } from "./light";
import { excerptOf } from "./note.logic";
import { Action, tap, useLight, Words } from "./parts";
import { ASSISTANT, Bot } from "./Scene";

/** The assistant's own dictation, apart from every draft in the app. */
const OWNER = "captains:assistant";

type Call =
  | { readonly step: "held" | "short" | "writing" }
  | { readonly step: "unsent"; readonly text: string }
  | { readonly step: "sent"; readonly text: string; readonly messageId: MessageId };

/** Hold to talk. His words go to the assistant's thread only when he lets go on the button. */
export function useCall(thread: ScopedThreadRef | null) {
  const { session, audioLevels, state, isAvailable, isBusy } = useGlobalVoiceInput();
  const [call, setCall] = useState<Call | null>(null);
  const [isAway, setIsAway] = useState(false);
  const words = useRef("");

  const close = () => {
    session.cancel(OWNER);
    session.setOwnerFocused(OWNER, false);
    setCall(null);
  };
  const send = async (text: string) => {
    if (!thread) return;
    const messageId = MessageId.make(uuidv4());
    try {
      await enqueueThreadOutboxMessage({
        ...thread,
        messageId,
        commandId: CommandId.make(uuidv4()),
        text,
        attachments: [],
        dispatchMode: "queue",
        createdAt: new Date().toISOString(),
      });
      tap("success");
      setCall({ step: "sent", text, messageId });
    } catch {
      tap("warning");
      setCall({ step: "unsent", text });
    }
  };
  return {
    call,
    isAway,
    levels: audioLevels,
    error: call?.step === "held" || call?.step === "writing" ? state.error : null,
    /** False when this phone cannot listen now. */
    canStart: thread !== null && isAvailable && !isBusy,
    start: () => {
      words.current = "";
      setIsAway(false);
      setCall({ step: "held" });
      tap("medium");
      session.setOwnerFocused(OWNER, true);
      void session.start({
        ...createVoiceInputTarget(
          OWNER,
          () => words.current,
          (text) => {
            words.current = text;
          },
          { start: 0, end: 0 },
        ),
        label: "Trợ lý",
      });
    },
    move: (next: boolean) => {
      setIsAway(next);
      tap(next ? "light" : "selection");
    },
    end: (isDropped: boolean) => {
      // The microphone may belong to a draft elsewhere; that one goes on.
      if (session.ownerKey !== OWNER) return close();
      const { phase } = session.controller.currentState;
      // An error stays on screen, so he learns why nothing was heard.
      if (phase === "error" && !isDropped) return;
      const what = endOf(phase, isDropped);
      const heard = () => {
        const text = words.current.trim();
        if (text) void send(text);
        else close();
      };
      if (what === "send") {
        setCall({ step: "writing" });
        session.queueSend(OWNER, heard);
      } else if (phase === "idle" && !isDropped) heard();
      else if (what === "short") {
        session.cancel(OWNER);
        setCall({ step: "short" });
      } else close();
    },
    send,
    close,
  };
}

export function AssistantCall(props: {
  readonly talk: ReturnType<typeof useCall>;
  readonly thread: ScopedThreadRef;
  readonly onOpen: () => void;
}) {
  const { palette } = useLight();
  const { talk, thread, onOpen } = props;
  const { call } = talk;
  if (!call) return null;
  const open = () => {
    talk.close();
    onOpen();
  };
  const parts = {
    onClose: talk.close,
    onOpen: open,
  };
  return (
    <WindowOverlay
      onRequestClose={talk.close}
      background={
        <Animated.View
          entering={FadeIn.duration(MOTION.flip)}
          pointerEvents="none"
          style={StyleSheet.absoluteFill}
        >
          <BlurView
            intensity={60}
            tint={palette.isNight ? "dark" : "light"}
            style={StyleSheet.absoluteFill}
          />
          <View style={[StyleSheet.absoluteFill, { backgroundColor: palette.bg, opacity: 0.66 }]} />
        </Animated.View>
      }
    >
      {talk.error !== null ? (
        <CallPage {...parts} title={talk.error} />
      ) : call.step === "sent" ? (
        <Sent {...parts} thread={thread} text={call.text} messageId={call.messageId} />
      ) : call.step === "unsent" ? (
        <CallPage
          {...parts}
          said={call.text}
          title="Chưa gửi được ạ."
          onRetry={() => void talk.send(call.text)}
        />
      ) : call.step === "short" ? (
        <CallPage {...parts} title="Anh giữ nút lâu hơn một chút rồi nói ạ." />
      ) : call.step === "writing" ? (
        <CallPage {...parts} title="Em đang chép lại lời anh." isWaiting />
      ) : (
        <Listening {...parts} levels={talk.levels} isAway={talk.isAway} />
      )}
    </WindowOverlay>
  );
}

function Listening(props: {
  readonly levels: SharedValue<ReadonlyArray<number>>;
  readonly isAway: boolean;
  readonly onClose: () => void;
  readonly onOpen: () => void;
}) {
  const { levels, isAway, ...parts } = props;
  const [voice, setVoice] = useState(0);
  useAnimatedReaction(
    () => levels.get().at(-1) ?? 0,
    (level, before) => {
      if (level !== before) scheduleOnRN(setVoice, level);
    },
  );
  return (
    <CallPage
      {...parts}
      title={isAway ? "Thả ra là em bỏ." : "Em nghe đây ạ."}
      hint={isAway ? "Kéo về nút để nói tiếp" : "Thả tay để gửi, kéo ra xa để bỏ"}
      voice={voice}
    />
  );
}

function Sent(props: {
  readonly thread: ScopedThreadRef;
  readonly text: string;
  readonly messageId: MessageId;
  readonly onClose: () => void;
  readonly onOpen: () => void;
}) {
  const { thread, text, messageId, ...parts } = props;
  const items = useAtomValue(environmentThreadDetails.quietVisibleTurnItemsAtom(thread));
  const run = useThreadShell(thread)?.latestRun ?? null;
  const written = items.map(({ item }) => item);
  if (isUnfinished(written, messageId, run))
    return (
      <CallPage
        {...parts}
        said={text}
        title="Chưa xong ạ."
        detail="Lượt này dừng giữa chừng. Anh mở cuộc trò chuyện xem giúp em."
      />
    );
  const reply = replyTo(written, messageId);
  return reply === null ? (
    <CallPage
      {...parts}
      said={text}
      title="Em đang xem ạ."
      detail="Anh đóng lại cũng được, câu trả lời nằm trong cuộc trò chuyện."
    />
  ) : (
    <CallPage {...parts} said={text} title={excerptOf(reply)} isReply />
  );
}

/** Words and controls only, so the design can be looked at without a microphone or a server. */
export function CallPage(props: {
  /** What he said. */
  readonly said?: string;
  readonly title: string;
  readonly detail?: string;
  /** While he holds the button there is nothing to press, only this. */
  readonly hint?: string;
  readonly voice?: number;
  readonly isReply?: boolean;
  readonly isWaiting?: boolean;
  readonly onRetry?: () => void;
  readonly onClose: () => void;
  readonly onOpen: () => void;
}) {
  const { hour } = useLight();
  const insets = useSafeAreaInsets();
  const { said, title, detail, hint, voice, isReply } = props;
  return (
    <View
      style={{
        flex: 1,
        paddingTop: insets.top + 36,
        paddingBottom: Math.max(24, insets.bottom + 8),
        paddingHorizontal: 24,
      }}
    >
      {said === undefined ? null : (
        <Words tone="muted" numberOfLines={3} style={{ fontSize: 17, marginBottom: 18 }}>
          “{said}”
        </Words>
      )}
      <Animated.View key={title} entering={FadeInDown.duration(MOTION.move)}>
        <Words
          kind="title"
          accessibilityLiveRegion="polite"
          numberOfLines={isReply ? 9 : 4}
          style={isReply ? { fontSize: 23, lineHeight: 30, fontWeight: "600" } : undefined}
        >
          {title}
        </Words>
      </Animated.View>
      {detail ? (
        <Words tone="muted" style={{ marginTop: 8 }}>
          {detail}
        </Words>
      ) : null}
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
        <Bot
          bot={ASSISTANT}
          unit={isReply ? 9 : 12}
          mood={hint === undefined ? "attention" : "talking"}
          hour={hour}
          {...(voice === undefined ? {} : { voice })}
          style={isReply ? { width: 230, height: 190 } : { width: 300, height: 250 }}
        />
      </View>
      {hint === undefined ? (
        <View style={{ flexDirection: "row", gap: 10 }}>
          {props.isWaiting ? (
            <Action label="Bỏ" onPress={props.onClose} style={{ flex: 1 }} />
          ) : (
            <>
              {props.onRetry ? (
                <Action label="Gửi lại" tone="strong" onPress={props.onRetry} style={{ flex: 1 }} />
              ) : (
                <Action
                  label="Mở cuộc trò chuyện"
                  tone="strong"
                  onPress={props.onOpen}
                  style={{ flex: 1 }}
                />
              )}
              <Action label="Xong" onPress={props.onClose} />
            </>
          )}
        </View>
      ) : (
        <Words tone="muted" style={{ textAlign: "center", minHeight: 48, paddingTop: 13 }}>
          {hint}
        </Words>
      )}
    </View>
  );
}
