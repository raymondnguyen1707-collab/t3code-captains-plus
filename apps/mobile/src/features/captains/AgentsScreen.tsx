/* oxlint-disable t3code/no-untranslated-copy -- This belongs to a personal fork and is Vietnamese by design. */
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import { useState } from "react";
import { Pressable, useWindowDimensions, View } from "react-native";
import Animated, { FadeIn, FadeOut } from "react-native-reanimated";

import { useVisibleThreadShells } from "../../state/entities";
import { useAdaptiveWorkspaceLayout } from "../layout/adaptive-workspace-context";
import { useSelectWorkspaceDetail } from "../layout/workspace/useSelectWorkspaceDetail";
import {
  agentKeyOf,
  type Agents,
  agentsOf,
  type AgentState,
  doingText,
  headlineOf,
  MOODS,
  type Place,
  stageOf,
} from "./agents.logic";
import { MacAway, useMac } from "./MacAway";
import { MOTION } from "./light";
import { AskCard, useAsk } from "./NeedsYou";
import { Action, Card, useLight, Words } from "./parts";
import { Bot, botOf, BotStage } from "./Scene";
import { Screen } from "./Screen";
import { useNow } from "./useNow";

export function AgentsScreen(props: { readonly onMore: () => void }) {
  const now = useNow();
  const threads = useVisibleThreadShells();
  const mac = useMac();
  const agents = agentsOf(threads, now.toISOString());
  const selectDetail = useSelectWorkspaceDetail();
  const { startNewTask } = useAdaptiveWorkspaceLayout();
  const [isList, setIsList] = useState(false);
  const open = (thread: EnvironmentThreadShell) =>
    selectDetail({
      name: "Thread",
      params: { environmentId: thread.environmentId, threadId: thread.id },
    });
  const { title, detail } = headlineOf(agents);
  if (mac.isAway && threads.length === 0)
    return (
      <Screen
        now={now}
        title=""
        isScrolling
        trailing={<RoundAction icon="more" label="Mở thêm" onPress={props.onMore} />}
      >
        <MacAway onRetry={mac.retry} />
      </Screen>
    );
  return (
    <Screen
      now={now}
      title={isList ? "Agents" : title}
      {...(isList ? {} : { detail })}
      isScrolling={isList}
      trailing={
        <>
          <RoundAction
            icon={isList ? "bots" : "list"}
            label={isList ? "Xem sân khấu" : "Xem danh sách"}
            onPress={() => setIsList(!isList)}
          />
          {isList ? <RoundAction icon="plus" label="Giao việc mới" onPress={startNewTask} /> : null}
          <RoundAction icon="more" label="Mở thêm" onPress={props.onMore} />
        </>
      }
    >
      {isList ? (
        <AgentList agents={agents} now={now} onOpen={open} />
      ) : (
        <Stage agents={agents} now={now} onOpen={open} onNew={startNewTask} />
      )}
    </Screen>
  );
}

const RoundAction = (props: {
  readonly icon: "bots" | "list" | "more" | "plus";
  readonly label: string;
  readonly onPress: () => void;
}) => (
  <Action {...props} style={{ width: 44, minHeight: 44, borderRadius: 22, paddingHorizontal: 0 }} />
);

function Stage(props: {
  readonly agents: Agents;
  readonly now: Date;
  readonly onOpen: (thread: EnvironmentThreadShell) => void;
  readonly onNew: () => void;
}) {
  const { hour } = useLight();
  const { width } = useWindowDimensions();
  const [chosen, setChosen] = useState<string | null>(null);
  const places = stageOf(props.agents);
  const shown = places.find(({ thread }) => agentKeyOf(thread) === chosen) ?? places[0];
  if (!shown)
    return (
      <View style={{ flex: 1, justifyContent: "flex-end" }}>
        <Card style={{ gap: 14 }}>
          <Words kind="heading">Chưa ai đi làm cả.</Words>
          <Words tone="muted">Giao một việc, agent của việc đó sẽ đứng ở đây.</Words>
          <Action label="Giao việc đầu tiên" tone="strong" onPress={props.onNew} />
        </Card>
      </View>
    );
  // The middle bot is as large as the phone allows; the others keep their share of it.
  const unit = Math.min(7.4, width / 53);
  const units = [unit, unit * 0.54, unit * 0.42] as const;
  return (
    <View style={{ flex: 1 }}>
      <BotStage
        accessibilityLabel={`${places.length} agent. Dùng nút Xem danh sách để nghe từng agent.`}
        hour={hour}
        bots={places.map(({ thread, state, ring }) => ({
          id: agentKeyOf(thread),
          ...botOf(thread),
          ring,
          unit: units[ring],
          mood: MOODS[state],
        }))}
        onSelect={({ nativeEvent }) => setChosen(nativeEvent.id)}
        style={{ flex: 1, marginHorizontal: -16 }}
      />
      <Animated.View
        key={agentKeyOf(shown.thread)}
        entering={FadeIn.duration(MOTION.snap)}
        exiting={FadeOut.duration(MOTION.snap)}
      >
        <ChosenCard place={shown} now={props.now} onOpen={() => props.onOpen(shown.thread)} />
      </Animated.View>
    </View>
  );
}

function ChosenCard(props: {
  readonly place: Place;
  readonly now: Date;
  readonly onOpen: () => void;
}) {
  const { thread, state } = props.place;
  return state === "waiting" ? (
    <WaitingCard thread={thread} now={props.now} onOpen={props.onOpen} />
  ) : (
    <Card style={{ gap: 4 }}>
      <Words kind="heading" numberOfLines={2}>
        {thread.title}
      </Words>
      <Words tone="muted">{doingText(thread, state, props.now)}</Words>
      <Action label="Mở" tone="strong" onPress={props.onOpen} style={{ marginTop: 10 }} />
    </Card>
  );
}

function WaitingCard(props: {
  readonly thread: EnvironmentThreadShell;
  readonly now: Date;
  readonly onOpen: () => void;
}) {
  const { height } = useWindowDimensions();
  const asked = useAsk(props.thread);
  // On a short phone the options would push the bots off their stage.
  const ask = height < 740 ? { ...asked, choice: null } : asked;
  return (
    <AskCard
      title={props.thread.title}
      detail={ask.text ?? ask.choice?.question ?? doingText(props.thread, "waiting", props.now)}
      ask={ask}
      onOpen={props.onOpen}
    />
  );
}

const GROUPS: ReadonlyArray<readonly [AgentState, string]> = [
  ["waiting", "Cần anh"],
  ["working", "Đang làm"],
  ["done", "Mới xong"],
  ["resting", "Nghỉ"],
];
const MOST_RESTING = 12;

function AgentList(props: {
  readonly agents: Agents;
  readonly now: Date;
  readonly onOpen: (thread: EnvironmentThreadShell) => void;
}) {
  return (
    <>
      {GROUPS.map(([state, title]) => {
        const threads = props.agents[state].slice(
          0,
          state === "resting" ? MOST_RESTING : undefined,
        );
        return threads.length === 0 ? null : (
          <View key={state} style={{ marginBottom: 14, paddingHorizontal: 8 }}>
            <Words
              kind="small"
              tone="muted"
              accessibilityRole="header"
              style={{ fontWeight: "600" }}
            >
              {title}
            </Words>
            {threads.map((thread) => (
              <AgentRow
                key={agentKeyOf(thread)}
                bot={botOf(thread)}
                title={thread.title}
                detail={doingText(thread, state, props.now)}
                state={state}
                onPress={() => props.onOpen(thread)}
              />
            ))}
          </View>
        );
      })}
    </>
  );
}

export function AgentRow(props: {
  readonly bot: { readonly rows: ReadonlyArray<string>; readonly color: string };
  readonly title: string;
  readonly detail: string;
  readonly state: AgentState;
  readonly onPress: () => void;
}) {
  const { hour, palette } = useLight();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${props.title}. ${props.detail}`}
      onPress={props.onPress}
      style={({ pressed }) => ({
        minHeight: 60,
        flexDirection: "row",
        alignItems: "center",
        gap: 14,
        opacity: pressed ? 0.6 : 1,
        borderBottomWidth: 0.5,
        borderColor: palette.line,
      })}
    >
      <Bot
        bot={props.bot}
        unit={2.35}
        mood={MOODS[props.state]}
        hour={hour}
        style={{ width: 44, height: 48 }}
      />
      <View style={{ flex: 1 }}>
        <Words kind="strong" numberOfLines={1}>
          {props.title}
        </Words>
        <Words kind="small" tone={props.state === "waiting" ? "sun" : "muted"} numberOfLines={1}>
          {props.detail}
        </Words>
      </View>
    </Pressable>
  );
}
