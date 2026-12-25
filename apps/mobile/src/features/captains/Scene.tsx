import type { ThreadGroup, ThreadId } from "@t3tools/contracts";
import { type BotLook, rowsOf, threadLook } from "@t3tools/shared/threadBots";
import { LOOK_COLORS } from "@t3tools/shared/threadSprites";
import { requireNativeView } from "expo";
import { type NativeSyntheticEvent, Platform, View, type ViewProps } from "react-native";

export type BotMood = "working" | "attention" | "idle" | "talking";
export interface StageBot {
  readonly id: string;
  readonly rows: ReadonlyArray<string>;
  readonly color: string;
  /** 0 stands in the middle, 1 and 2 walk around it. */
  readonly ring: 0 | 1 | 2;
  /** Points per pixel of the bot, which is 14 pixels wide. */
  readonly unit: number;
  readonly mood: BotMood;
}
type StageProps = ViewProps & {
  readonly bots: ReadonlyArray<StageBot>;
  readonly hour: number;
  /** Loudness of the voice, 0 to 1. A talking bot moves with it. */
  readonly voice?: number;
  readonly onSelect?: (event: NativeSyntheticEvent<{ readonly id: string }>) => void;
};
export interface CloudBrain {
  readonly positions: ReadonlyArray<number>;
  readonly kinds: ReadonlyArray<number>;
  readonly links: ReadonlyArray<number>;
  readonly colors: ReadonlyArray<string>;
}
type BrainProps = ViewProps & {
  readonly brain: CloudBrain;
  readonly isNight: boolean;
  readonly lobe: number;
  readonly onSelect?: (event: NativeSyntheticEvent<{ readonly index: number }>) => void;
};

/** SceneKit exists on Apple systems only. Elsewhere the space stays empty and the words still work. */
const isNative = Platform.OS === "ios";
const NativeStage = isNative ? requireNativeView<StageProps>("CaptainsScene", "BotStage") : null;
const NativeBrain = isNative ? requireNativeView<BrainProps>("CaptainsScene", "Brain") : null;

export const BotStage = (props: StageProps) =>
  NativeStage ? <NativeStage {...props} /> : <View {...props} />;
export const BrainCloud = (props: BrainProps) =>
  NativeBrain ? <NativeBrain {...props} /> : <View {...props} />;

const partsOf = (look: BotLook) => ({ rows: rowsOf(look), color: LOOK_COLORS[look.color] });
export const botOf = (thread: {
  readonly id: ThreadId;
  readonly group?: Pick<ThreadGroup, "id" | "icon"> | null | undefined;
}) => partsOf(threadLook(thread));

/** The assistant is a bot like the others, so it has a face and not a glowing ball. */
export const ASSISTANT = partsOf({ name: "cat", color: "orange" });

/** One bot alone, standing in a box. */
export function Bot(props: {
  readonly bot: { readonly rows: ReadonlyArray<string>; readonly color: string };
  readonly unit: number;
  readonly mood: BotMood;
  readonly hour: number;
  readonly voice?: number;
  readonly style?: ViewProps["style"];
}) {
  const { bot, unit, mood, hour, voice, style } = props;
  return (
    <BotStage
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      hour={hour}
      {...(voice === undefined ? {} : { voice })}
      bots={[{ id: "one", ...bot, ring: 0, unit, mood }]}
      style={style}
    />
  );
}
