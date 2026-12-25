/* oxlint-disable t3code/no-untranslated-copy -- This belongs to a personal fork and is Vietnamese by design. */
import { useIsFocused } from "@react-navigation/native";
import { clockText, nowAndNext } from "@t3tools/shared/dayPlan";
import { useEffect, useState } from "react";
import { Pressable, Switch, useWindowDimensions, View } from "react-native";
import Animated, { LinearTransition } from "react-native-reanimated";

import * as Dialog from "../../components/ui/Dialog";
import { RefreshControl } from "../../components/ui/RefreshControl";
import { useVisibleThreadShells } from "../../state/entities";
import { useSelectWorkspaceDetail } from "../layout/workspace/useSelectWorkspaceDetail";
import { type Agents, agentsOf } from "../captains/agents.logic";
import { DayCurve } from "../captains/DayCurve";
import { MOTION } from "../captains/light";
import { MacAway, useMac } from "../captains/MacAway";
import { NeedsYouDeck } from "../captains/NeedsYou";
import { Action, Card, Check, tap, useLight, Words } from "../captains/parts";
import { botOf, BotStage } from "../captains/Scene";
import { Screen } from "../captains/Screen";
import { awayText, headlineOf } from "./day.logic";
import { areRemindersOn, mayNotify, stopReminders } from "./reminders";
import { minuteOf, type Today, useToday } from "./useToday";

export function TodayScreen(props: { readonly onAgents: () => void }) {
  const today = useToday(useIsFocused());
  const { width } = useWindowDimensions();
  const selectDetail = useSelectWorkspaceDetail();
  const { files, now } = today;
  const threads = useVisibleThreadShells();
  const agents = agentsOf(threads, now.toISOString());
  const mac = useMac();
  const isCutOff = mac.isAway || files?.isUnreachable === true;
  if (mac.isAway && files === null && threads.length === 0)
    return (
      <Screen now={now} hasSky isScrolling>
        <DateLine now={now} />
        <MacAway onRetry={mac.retry} />
      </Screen>
    );
  return (
    <Screen
      now={now}
      hasSky
      isScrolling
      refreshControl={<RefreshControl refreshing={false} onRefresh={today.refresh} />}
    >
      <DateLine now={now} />
      <DayCurve entries={today.entries} width={width} />
      <Now today={today} />
      {isCutOff ? <Away today={today} onRetry={mac.retry} /> : null}
      <Animated.View layout={LinearTransition.duration(MOTION.move)} style={{ marginTop: 22 }}>
        {agents.waiting.length > 0 ? (
          <NeedsYouDeck
            threads={agents.waiting}
            now={now}
            onOpen={(thread) =>
              selectDetail({
                name: "Thread",
                params: { environmentId: thread.environmentId, threadId: thread.id },
              })
            }
          />
        ) : threads.length === 0 ? null : (
          <Quiet agents={agents} onPress={props.onAgents} />
        )}
      </Animated.View>
      <Tasks today={today} />
      <Reminders today={today} />
    </Screen>
  );
}

function DateLine({ now }: { readonly now: Date }) {
  const day = now.toLocaleDateString("vi-VN", {
    weekday: "long",
    day: "numeric",
    month: "numeric",
  });
  return (
    <View style={{ flexDirection: "row", justifyContent: "space-between", paddingHorizontal: 8 }}>
      <Words kind="strong">{day.charAt(0).toUpperCase() + day.slice(1)}</Words>
      <Words kind="strong">{clockText(minuteOf(now))}</Words>
    </View>
  );
}

function Now({ today }: { readonly today: Today }) {
  const minute = minuteOf(today.now);
  const total = today.files?.plan?.priorities.length ?? 0;
  const { number, title, detail } = headlineOf({
    ...nowAndNext(today.entries, minute),
    minute,
    done: total - today.undone.length,
    total,
    isKnown: today.files !== null && !today.files.isLoading,
  });
  return (
    <View accessible style={{ paddingHorizontal: 8, marginTop: -18 }}>
      {number === null ? null : <Words kind="number">{number}</Words>}
      <Words kind={number === null ? "title" : "strong"} style={{ marginTop: 6 }}>
        {title}
      </Words>
      {detail ? (
        <Words tone="muted" style={{ marginTop: 2 }}>
          {detail}
        </Words>
      ) : null}
    </View>
  );
}

const Away = (props: { readonly today: Today; readonly onRetry: () => void }) => (
  <Card style={{ marginTop: 18, gap: 4 }}>
    <Words kind="strong">Chưa nối được với máy Mac.</Words>
    <Words kind="small" tone="muted">
      {awayText(props.today.savedAt, props.today.now)}
    </Words>
    <Action
      label="Thử nối lại"
      onPress={props.onRetry}
      style={{ marginTop: 10, alignSelf: "flex-start" }}
    />
  </Card>
);

function Quiet(props: { readonly agents: Agents; readonly onPress: () => void }) {
  const { hour } = useLight();
  const { working, done, resting } = props.agents;
  const shown = [...working, ...done, ...resting].slice(0, 2);
  const text =
    working.length > 0
      ? `${working.length} agent đang làm`
      : done.length > 0
        ? `${done.length} việc vừa có kết quả`
        : "Cả đội đang nghỉ";
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Không ai cần anh. ${text}`}
      onPress={() => {
        tap("selection");
        props.onPress();
      }}
    >
      <Card style={{ flexDirection: "row", alignItems: "center", gap: 14, minHeight: 92 }}>
        <View pointerEvents="none" style={{ flexDirection: "row" }}>
          {shown.map((thread) => (
            <BotStage
              key={thread.id}
              hour={hour}
              bots={[
                {
                  id: thread.id,
                  ...botOf(thread),
                  ring: 0,
                  unit: 3.1,
                  mood: working.includes(thread) ? "working" : "idle",
                },
              ]}
              style={{ width: 54, height: 62 }}
            />
          ))}
        </View>
        <View style={{ flex: 1 }}>
          <Words kind="strong">Không ai cần anh</Words>
          <Words kind="small" tone="muted">
            {text}
          </Words>
        </View>
      </Card>
    </Pressable>
  );
}

function Tasks({ today }: { readonly today: Today }) {
  const { files, done, waiting, savedAt, markDone } = today;
  if (files === null || files.isLoading) return null;
  const tasks = files.plan?.priorities ?? [];
  return (
    <View style={{ marginTop: 26, paddingHorizontal: 8 }}>
      <Words kind="strong" accessibilityRole="header" style={{ marginBottom: 4 }}>
        Việc hôm nay
      </Words>
      {tasks.length === 0 ? (
        <Words tone="muted">
          {savedAt === null
            ? "Chưa có kế hoạch. Anh gọi trợ lý và nhắn “kế hoạch hôm nay” ạ."
            : "Nối lại được với máy Mac thì em hiện kế hoạch ở đây ạ."}
        </Words>
      ) : (
        tasks.map(({ id, title, why }) => (
          <Check
            key={id}
            title={title}
            detail={why}
            isDone={done.includes(id)}
            onChange={(isDone) => markDone(id, isDone)}
          />
        ))
      )}
      {waiting > 0 ? (
        <Words kind="small" tone="muted" accessibilityLiveRegion="polite" style={{ marginTop: 6 }}>
          {`${waiting} thay đổi đang chờ gửi sang máy Mac.`}
        </Words>
      ) : null}
    </View>
  );
}

function Reminders({ today }: { readonly today: Today }) {
  const { palette } = useLight();
  const [isOn, setIsOn] = useState(false);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- iOS knows whether reminders are scheduled
  useEffect(() => {
    void areRemindersOn().then(setIsOn, () => undefined);
  }, []);
  if ((today.files?.routine.length ?? 0) === 0) return null;
  const change = async (next: boolean) => {
    if (next && !(await mayNotify())) {
      Dialog.alert(
        "Chưa bật được thông báo",
        "Anh cho phép thông báo trong Cài đặt iOS giúp em ạ.",
      );
      return;
    }
    await (next ? today.turnOnReminders() : stopReminders());
    setIsOn(await areRemindersOn());
  };
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        marginTop: 20,
        paddingTop: 16,
        paddingHorizontal: 8,
        borderTopWidth: 0.5,
        borderColor: palette.line,
      }}
    >
      <View style={{ flex: 1 }}>
        <Words kind="strong">Nhắc theo lịch</Words>
        <Words kind="small" tone="muted">
          Đầu khung kế hoạch, làm sâu và tổng kết
        </Words>
      </View>
      <Switch
        accessibilityLabel="Nhắc theo lịch"
        value={isOn}
        trackColor={{ true: palette.ink, false: palette.track }}
        ios_backgroundColor={palette.track}
        thumbColor={isOn ? palette.bg : "#ffffff"}
        onValueChange={(next) => void change(next).catch(() => undefined)}
      />
    </View>
  );
}
