/* oxlint-disable t3code/no-untranslated-copy -- This belongs to a personal fork and is Vietnamese by design. */
import type { ThreadId } from "@t3tools/contracts";
import type { ReactNode } from "react";
import { Pressable, View } from "react-native";

import { useAppearancePreferences } from "../settings/appearance/AppearancePreferencesProvider";
import { hourOf } from "./light";
import { builtRows, hourInTheme } from "./newTask.logic";
import { Glass, Light, tap, useLight, Words } from "./parts";
import { Bot, botOf } from "./Scene";
import { Sky } from "./Screen";

/** The light of a page that also holds T3 Code's own controls. */
function PageLight(props: { readonly at: string; readonly children: ReactNode }) {
  const { themeAppearance } = useAppearancePreferences();
  return (
    <Light hour={hourInTheme(hourOf(new Date(props.at)), themeAppearance === "dark")}>
      {props.children}
    </Light>
  );
}

/** The sky behind the whole page. */
export const NewTaskSky = (props: { readonly at: string }) => (
  <PageLight at={props.at}>
    <Ground />
  </PageLight>
);
function Ground() {
  const { palette, hour } = useLight();
  return (
    <View
      pointerEvents="none"
      style={{
        position: "absolute",
        top: 0,
        bottom: 0,
        left: 0,
        right: 0,
        backgroundColor: palette.bg,
      }}
    >
      <Sky hour={hour} floor={palette.bg} />
    </View>
  );
}

interface NewTask {
  readonly threadId: ThreadId;
  readonly at: string;
  readonly promptLength: number;
  /** Null when the task belongs to no project. */
  readonly project: string | null;
  readonly machine: string;
  readonly isConnected: boolean;
  readonly isDisabled: boolean;
  /** With the keyboard up there is room for the bot and the chips only. */
  readonly isCompact: boolean;
  readonly onProject: () => void;
  readonly onMachine: () => void;
  readonly notice: ReactNode;
}
/** Above the field of a new task: the bot he is making, where it will work and on which Mac. */
export const NewTaskHero = (props: NewTask) => (
  <PageLight at={props.at}>
    <Hero {...props} />
  </PageLight>
);

function Hero(props: NewTask) {
  const { hour } = useLight();
  const { isCompact, isConnected, isDisabled } = props;
  const { rows, color } = botOf({ id: props.threadId });
  const side = isCompact ? 104 : 190;
  return (
    <View testID="new-task-hero" style={{ alignSelf: "stretch", paddingHorizontal: 24 }}>
      <Bot
        bot={{ rows: builtRows(rows, props.promptLength), color }}
        unit={isCompact ? 5.2 : 9.5}
        mood="attention"
        hour={hour}
        style={{ width: side, height: side, alignSelf: "center" }}
      />
      {isCompact ? null : (
        <Words kind="title" accessibilityRole="header" style={{ marginTop: 14 }}>
          Giao việc gì ạ?
        </Words>
      )}
      <View
        style={{
          flexDirection: "row",
          flexWrap: "wrap",
          gap: 8,
          marginTop: isCompact ? 8 : 16,
          justifyContent: isCompact ? "center" : "flex-start",
        }}
      >
        <Chip
          text={props.project ?? "Chưa chọn dự án"}
          label={props.project === null ? "Chọn dự án" : `Dự án ${props.project}. Đổi dự án`}
          isDisabled={isDisabled}
          onPress={props.onProject}
        />
        <Chip
          text={isConnected ? props.machine : `${props.machine}, chưa nối`}
          label={`Máy ${props.machine}, ${isConnected ? "đã nối" : "chưa nối"}. Đổi máy`}
          isDisabled={isDisabled}
          onPress={props.onMachine}
        />
      </View>
      {isConnected || isCompact ? null : (
        <Words kind="small" tone="muted" style={{ marginTop: 12 }}>
          Anh cứ giao, em gửi khi nối lại ạ.
        </Words>
      )}
      {props.notice ? <View style={{ marginTop: 12 }}>{props.notice}</View> : null}
    </View>
  );
}

const Chip = (props: {
  readonly text: string;
  readonly label: string;
  readonly isDisabled: boolean;
  readonly onPress: () => void;
}) => (
  <Pressable
    accessibilityRole="button"
    accessibilityLabel={props.label}
    accessibilityState={{ disabled: props.isDisabled }}
    disabled={props.isDisabled}
    onPress={() => {
      tap("selection");
      props.onPress();
    }}
    style={({ pressed }) => ({
      maxWidth: "100%",
      opacity: props.isDisabled ? 0.45 : pressed ? 0.75 : 1,
      transform: [{ scale: pressed ? 0.97 : 1 }],
    })}
  >
    <Glass
      style={{ minHeight: 44, borderRadius: 22, paddingHorizontal: 16, justifyContent: "center" }}
    >
      <Words kind="strong" numberOfLines={1} style={{ fontSize: 15 }}>
        {props.text}
      </Words>
    </Glass>
  </Pressable>
);
