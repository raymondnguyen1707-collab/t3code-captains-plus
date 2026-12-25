/* oxlint-disable t3code/no-untranslated-copy -- This belongs to a personal fork and is Vietnamese by design. */
import { useEffect } from "react";
import { Pressable, useWindowDimensions, View } from "react-native";
import { GestureDetector, usePanGesture } from "react-native-gesture-handler";
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { scheduleOnRN } from "react-native-worklets";

import * as Dialog from "../../components/ui/Dialog";
import { type MainTab } from "../layout/workspace/navigation-tab-order";
import { useSelectWorkspaceDetail } from "../layout/workspace/useSelectWorkspaceDetail";
import { useSelectWorkspaceTab } from "../layout/workspace/useSelectWorkspaceTab";
import { useWorkspaceTabs } from "../layout/workspace/WorkspaceTabsContext";
import { AssistantCall, useCall } from "./AssistantCall";
import { isAwayAt } from "./call.logic";
import { hourOf } from "./light";
import { Glass, Glyph, type GlyphName, Light, tap, useLight, Words } from "./parts";
import { ASSISTANT, Bot } from "./Scene";
import { useAssistant } from "./useAssistant";
import { useNow } from "./useNow";

const TABS: ReadonlyArray<readonly [MainTab, string, GlyphName]> = [
  ["today", "Hôm nay", "sun"],
  ["agents", "Agents", "bots"],
  ["brain", "Brain", "brain"],
  ["rhythm", "Nhịp", "ring"],
];
const HEIGHT = 62;
const PAD = 4;
const HOLD_MS = 260;

export function CaptainsDock() {
  const workspace = useWorkspaceTabs()!;
  const selectTab = useSelectWorkspaceTab();
  const selectDetail = useSelectWorkspaceDetail();
  const assistant = useAssistant();
  const now = useNow();
  const talk = useCall(assistant);
  const openChat = () =>
    assistant
      ? selectDetail({ name: "Thread", params: assistant })
      : Dialog.alert(
          "Chưa gọi được trợ lý",
          "Trợ lý chạy trên máy Mac. Anh mở T3 trên Mac rồi thử lại ạ.",
        );
  return (
    <Light hour={hourOf(now)}>
      <Dock
        selected={workspace.settingsOpen ? null : workspace.state.selectedTab}
        onSelect={selectTab}
        onAssistant={openChat}
        onHold={() => {
          if (talk.canStart) talk.start();
          else if (!assistant) openChat();
          else
            Dialog.alert(
              "Chưa nghe được",
              "iPhone chưa sẵn sàng chép lời nói. Anh chạm vào trợ lý để gõ, hoặc xem phần giọng nói trong Cài đặt ạ.",
            );
        }}
        onHoldMove={talk.move}
        onHoldEnd={talk.end}
      />
      {assistant ? <AssistantCall talk={talk} thread={assistant} onOpen={openChat} /> : null}
    </Light>
  );
}

/** Four places and one helper, within reach of a thumb. */
export function Dock(props: {
  readonly selected: string | null;
  readonly onSelect: (tab: MainTab) => void;
  readonly onAssistant: () => void;
  readonly onHold: () => void;
  /** The finger left the button far enough to drop the words, or came back. */
  readonly onHoldMove: (isAway: boolean) => void;
  readonly onHoldEnd: (isDropped: boolean) => void;
}) {
  const { palette, hour } = useLight();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const barWidth = Math.min(width, 440) - 32 - HEIGHT - 12;
  const cell = (barWidth - PAD * 2) / TABS.length;
  const index = TABS.findIndex(([tab]) => tab === props.selected);
  const x = useSharedValue(Math.max(0, index) * cell);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- moves the pill to the tab chosen anywhere in the app
  useEffect(() => {
    if (index >= 0) x.set(withSpring(index * cell, { duration: 320, dampingRatio: 0.8 }));
  }, [index, cell, x]);
  const { onHold, onHoldMove, onHoldEnd } = props;
  const isAway = useSharedValue(false);
  const hold = usePanGesture({
    activateAfterLongPress: HOLD_MS,
    onActivate: () => {
      "worklet";
      isAway.set(false);
      scheduleOnRN(onHold);
    },
    onUpdate: (event) => {
      "worklet";
      const next = isAwayAt(event.translationX, event.translationY);
      if (next === isAway.get()) return;
      isAway.set(next);
      scheduleOnRN(onHoldMove, next);
    },
    onDeactivate: (event) => {
      "worklet";
      scheduleOnRN(onHoldEnd, event.canceled || isAway.get());
    },
  });
  const pill = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }] }));
  return (
    <View
      pointerEvents="box-none"
      style={{
        position: "absolute",
        left: 16,
        right: 16,
        bottom: Math.max(16, insets.bottom - 8),
        flexDirection: "row",
        gap: 12,
        justifyContent: "center",
      }}
    >
      <Glass
        accessibilityRole="tablist"
        style={{
          width: barWidth,
          height: HEIGHT,
          borderRadius: HEIGHT / 2,
          padding: PAD,
          flexDirection: "row",
        }}
      >
        {index < 0 ? null : (
          <Animated.View
            style={[
              {
                position: "absolute",
                top: PAD,
                bottom: PAD,
                left: PAD,
                width: cell,
                borderRadius: HEIGHT / 2 - PAD,
                backgroundColor: palette.fill,
              },
              pill,
            ]}
          />
        )}
        {TABS.map(([tab, label, glyph], at) => {
          const color = at === index ? palette.ink : palette.muted;
          return (
            <Pressable
              key={tab}
              accessibilityRole="tab"
              accessibilityLabel={label}
              accessibilityState={{ selected: at === index }}
              onPress={() => {
                tap("selection");
                props.onSelect(tab);
              }}
              style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 2 }}
            >
              <Glyph name={glyph} size={23} color={color} />
              <Words
                numberOfLines={1}
                maxFontSizeMultiplier={1.1}
                style={{ fontSize: 11, lineHeight: 13, fontWeight: "600", letterSpacing: 0, color }}
              >
                {label}
              </Words>
            </Pressable>
          );
        })}
      </Glass>
      <GestureDetector gesture={hold}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Trợ lý"
          accessibilityHint="Chạm để gõ, giữ để nói"
          onPress={() => {
            tap("medium");
            props.onAssistant();
          }}
          style={({ pressed }) => ({ transform: [{ scale: pressed ? 0.92 : 1 }] })}
        >
          <Glass
            style={{
              width: HEIGHT,
              height: HEIGHT,
              borderRadius: HEIGHT / 2,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Bot
              bot={ASSISTANT}
              unit={2.5}
              mood="attention"
              hour={hour}
              style={{ width: 48, height: 48 }}
            />
          </Glass>
        </Pressable>
      </GestureDetector>
    </View>
  );
}
