/* oxlint-disable t3code/no-untranslated-copy -- This belongs to a personal fork and is Vietnamese by design. */
import * as Haptics from "expo-haptics";
import { GlassView, isGlassEffectAPIAvailable } from "expo-glass-effect";
import { createContext, type ReactNode, use, useState } from "react";
import {
  Platform,
  Pressable,
  type StyleProp,
  Text,
  type TextProps,
  type TextStyle,
  View,
  type ViewProps,
  type ViewStyle,
} from "react-native";
import { GestureDetector, usePanGesture } from "react-native-gesture-handler";
import Animated, {
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import Svg, { Path } from "react-native-svg";
import { scheduleOnRN } from "react-native-worklets";

import { type Palette, paletteAt } from "./light";

const LightContext = createContext<{ readonly hour: number; readonly palette: Palette }>({
  hour: 12,
  palette: paletteAt(12),
});
export const Light = (props: { readonly hour: number; readonly children: ReactNode }) => (
  <LightContext value={{ hour: props.hour, palette: paletteAt(props.hour) }}>
    {props.children}
  </LightContext>
);
export const useLight = () => use(LightContext);

const SYSTEM = Platform.OS === "ios" ? "System" : undefined;
const KINDS = {
  number: { fontSize: 64, lineHeight: 66, fontWeight: "600", letterSpacing: -2.6 },
  title: { fontSize: 30, lineHeight: 34, fontWeight: "700", letterSpacing: -0.8 },
  heading: { fontSize: 21, lineHeight: 26, fontWeight: "600", letterSpacing: -0.4 },
  strong: { fontSize: 16, lineHeight: 21, fontWeight: "600", letterSpacing: -0.2 },
  body: { fontSize: 16, lineHeight: 22, fontWeight: "400", letterSpacing: -0.2 },
  small: { fontSize: 14, lineHeight: 19, fontWeight: "400", letterSpacing: -0.1 },
} as const satisfies Record<string, TextStyle>;

export function Words({
  kind = "body",
  tone = "ink",
  style,
  ...props
}: TextProps & {
  readonly kind?: keyof typeof KINDS;
  readonly tone?: "ink" | "muted" | "sun" | "inverse";
}) {
  const { palette } = useLight();
  const color = {
    ink: palette.ink,
    muted: palette.muted,
    sun: palette.sunText,
    inverse: palette.bg,
  };
  return (
    <Text
      maxFontSizeMultiplier={kind === "number" ? 1.15 : 1.5}
      {...props}
      style={[
        { fontFamily: SYSTEM, fontVariant: ["tabular-nums"], color: color[tone] },
        KINDS[kind],
        style,
      ]}
    />
  );
}

export function Card({ style, ...props }: ViewProps) {
  const { palette } = useLight();
  return (
    <View
      {...props}
      style={[
        {
          backgroundColor: palette.card,
          borderRadius: 28,
          borderCurve: "continuous",
          borderWidth: 0.5,
          borderColor: palette.line,
          padding: 18,
          shadowColor: "#0c1016",
          shadowOpacity: palette.isNight ? 0 : 0.09,
          shadowRadius: 18,
          shadowOffset: { width: 0, height: 12 },
        },
        style,
      ]}
    />
  );
}

export function Glass({ style, ...props }: ViewProps) {
  const { palette } = useLight();
  const shape: StyleProp<ViewStyle> = [{ borderCurve: "continuous", overflow: "hidden" }, style];
  return Platform.OS === "ios" && isGlassEffectAPIAvailable() ? (
    <GlassView
      {...props}
      glassEffectStyle="regular"
      colorScheme={palette.isNight ? "dark" : "light"}
      style={shape}
    />
  ) : (
    <View
      {...props}
      style={[
        { backgroundColor: palette.glass, borderWidth: 0.5, borderColor: palette.line },
        shape,
      ]}
    />
  );
}

const PATHS = {
  check: "M5.5 12.5l4.2 4.2L18.5 8",
  arrow: "M5 12h14M13 6l6 6-6 6",
  plus: "M12 5v14M5 12h14",
  more: "M6 12h.01M12 12h.01M18 12h.01",
  list: "M9 6.5h11M9 12h11M9 17.5h11M4.5 6.5h.01M4.5 12h.01M4.5 17.5h.01",
  search: "M16 16l4 4M17.2 11a6.2 6.2 0 1 1-12.4 0 6.2 6.2 0 0 1 12.4 0",
  sun: "M16.2 12a4.2 4.2 0 1 1-8.4 0 4.2 4.2 0 0 1 8.4 0M12 2.6v2.2M12 19.2v2.2M2.6 12h2.2M19.2 12h2.2M5.4 5.4L7 7M17 17l1.6 1.6M18.6 5.4L17 7M7 17l-1.6 1.6",
  bots: "M5 9h4.5a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2M6 12.6v1M8.6 12.6v1M14.5 6.5h5A1.5 1.5 0 0 1 21 8v4.5a1.5 1.5 0 0 1-1.5 1.5h-5M16.6 9.6v1M19 9.6v1",
  brain:
    "M12 5.2C10.6 3 6.8 3.5 6.4 6.5 3.9 7 3.3 10 4.8 11.7 3.3 14 4.8 17 7.2 17.1 8 20 11 20.3 12 18.5zM12 5.2c1.4-2.2 5.2-1.7 5.6 1.3 2.5.5 3.1 3.5 1.6 5.2 1.5 2.3 0 5.3-2.4 5.4-.8 2.9-3.8 3.2-4.8 1.4",
  ring: "M12 3.5a8.5 8.5 0 1 1-8 5.6M12 7.5V12l3 2",
} as const;
export type GlyphName = keyof typeof PATHS;
export const Glyph = (props: {
  readonly name: GlyphName;
  readonly color: string;
  readonly size?: number;
  readonly weight?: number;
}) => (
  <Svg width={props.size ?? 22} height={props.size ?? 22} viewBox="0 0 24 24" fill="none">
    <Path
      d={PATHS[props.name]}
      stroke={props.color}
      strokeWidth={props.weight ?? 1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </Svg>
);

export function Action(props: {
  readonly label: string;
  readonly onPress: () => void;
  readonly tone?: "plain" | "strong" | "sun";
  readonly icon?: GlyphName;
  readonly isDisabled?: boolean;
  readonly style?: StyleProp<ViewStyle>;
}) {
  const { palette } = useLight();
  const tone = props.tone ?? "plain";
  const background = { plain: palette.fill, strong: palette.ink, sun: palette.sun }[tone];
  const color = { plain: palette.ink, strong: palette.bg, sun: palette.onSun }[tone];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={props.label}
      accessibilityState={{ disabled: props.isDisabled === true }}
      disabled={props.isDisabled === true}
      onPress={() => {
        tap("selection");
        props.onPress();
      }}
      style={({ pressed }) => [
        {
          minHeight: 48,
          borderRadius: 24,
          paddingHorizontal: 18,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: background,
          opacity: props.isDisabled ? 0.45 : pressed ? 0.75 : 1,
          transform: [{ scale: pressed ? 0.97 : 1 }],
        },
        props.style,
      ]}
    >
      {props.icon ? (
        <Glyph name={props.icon} color={color} weight={props.icon === "more" ? 3 : 1.9} />
      ) : (
        <Words kind="strong" numberOfLines={1} style={{ color, fontSize: 15 }}>
          {props.label}
        </Words>
      )}
    </Pressable>
  );
}

/** A tap the finger can feel. A phone that cannot do it stays quiet. */
export function tap(kind: "selection" | "light" | "medium" | "success" | "warning"): void {
  const done =
    kind === "selection"
      ? Haptics.selectionAsync()
      : kind === "success" || kind === "warning"
        ? Haptics.notificationAsync(
            kind === "success"
              ? Haptics.NotificationFeedbackType.Success
              : Haptics.NotificationFeedbackType.Warning,
          )
        : Haptics.impactAsync(
            kind === "light"
              ? Haptics.ImpactFeedbackStyle.Light
              : Haptics.ImpactFeedbackStyle.Medium,
          );
  void done.catch(() => undefined);
}

const KNOB = 62;
const INSET = 4;
/** Far enough that a brush of the thumb never approves anything. */
const COMMIT = 0.8;

/** Slides to say yes. A button would be too easy to hit for something that spends or changes. */
export function SlideToApprove(props: {
  readonly label: string;
  readonly isBusy: boolean;
  readonly onApprove: () => void;
}) {
  const { palette } = useLight();
  const { label, isBusy, onApprove } = props;
  const [width, setWidth] = useState(0);
  const [isPast, setIsPast] = useState(false);
  const x = useSharedValue(0);
  const reach = Math.max(1, width - KNOB - INSET * 2);
  const cross = (next: boolean) => {
    setIsPast(next);
    tap(next ? "medium" : "light");
  };
  const approve = () => {
    tap("success");
    onApprove();
  };
  const pan = usePanGesture({
    enabled: !isBusy,
    activeOffsetX: 4,
    failOffsetY: [-16, 16],
    onUpdate: (event) => {
      "worklet";
      const next = Math.min(reach, Math.max(0, event.translationX));
      const [was, is] = [x.get() / reach >= COMMIT, next / reach >= COMMIT];
      x.set(next);
      if (was !== is) scheduleOnRN(cross, is);
    },
    onDeactivate: (event) => {
      "worklet";
      if (!event.canceled && x.get() / reach >= COMMIT) scheduleOnRN(approve);
    },
    onFinalize: () => {
      "worklet";
      x.set(withSpring(0, { duration: 380, dampingRatio: 0.86 }));
      scheduleOnRN(setIsPast, false);
    },
  });
  const knob = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }] }));
  const fill = useAnimatedStyle(() => ({
    width: x.get() + KNOB + INSET,
    opacity: x.get() > 1 ? 1 : 0,
  }));
  const words = useAnimatedStyle(() => ({
    opacity: isPast ? 1 : interpolate(x.get() / reach, [0, 0.4], [1, 0], "clamp"),
  }));
  return (
    <GestureDetector gesture={pan}>
      <View
        accessible
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityHint="Trượt sang phải hết cỡ để duyệt"
        accessibilityState={{ busy: isBusy }}
        accessibilityActions={[{ name: "activate", label }]}
        onAccessibilityAction={approve}
        onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}
        style={{
          height: 58,
          borderRadius: 29,
          backgroundColor: palette.fill,
          overflow: "hidden",
          justifyContent: "center",
        }}
      >
        <Animated.View
          style={[
            {
              position: "absolute",
              left: 0,
              top: 0,
              bottom: 0,
              borderRadius: 29,
              backgroundColor: palette.sun,
            },
            fill,
          ]}
        />
        <Animated.View
          style={[{ alignItems: "center", paddingLeft: isPast ? 0 : KNOB / 2 }, words]}
        >
          <Words
            kind="strong"
            style={isPast ? { color: palette.onSun, marginRight: KNOB } : undefined}
          >
            {isBusy ? "Đang gửi" : isPast ? "Thả để duyệt" : label}
          </Words>
        </Animated.View>
        <Animated.View
          style={[
            {
              position: "absolute",
              left: INSET,
              top: INSET,
              width: KNOB,
              height: 50,
              borderRadius: 25,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: palette.ink,
            },
            knob,
          ]}
        >
          <Glyph name={isPast ? "check" : "arrow"} color={palette.bg} />
        </Animated.View>
      </View>
    </GestureDetector>
  );
}

export function Check(props: {
  readonly title: string;
  readonly detail?: string | undefined;
  readonly isDone: boolean;
  readonly onChange: (isDone: boolean) => void;
}) {
  const { palette } = useLight();
  const { title, detail, isDone, onChange } = props;
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityLabel={title}
      accessibilityState={{ checked: isDone }}
      onPress={() => {
        tap(isDone ? "selection" : "success");
        onChange(!isDone);
      }}
      style={({ pressed }) => ({
        flexDirection: "row",
        gap: 12,
        minHeight: 48,
        paddingVertical: 10,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <View
        style={{
          width: 26,
          height: 26,
          borderRadius: 13,
          alignItems: "center",
          justifyContent: "center",
          borderWidth: isDone ? 0 : 1.8,
          borderColor: palette.muted,
          backgroundColor: isDone ? palette.ink : "transparent",
        }}
      >
        {isDone ? <Glyph name="check" size={15} weight={3} color={palette.bg} /> : null}
      </View>
      <View style={{ flex: 1, paddingTop: 2 }}>
        <Words
          tone={isDone ? "muted" : "ink"}
          style={{ fontWeight: "500", textDecorationLine: isDone ? "line-through" : "none" }}
        >
          {title}
        </Words>
        {detail ? (
          <Words kind="small" tone="muted">
            {detail}
          </Words>
        ) : null}
      </View>
    </Pressable>
  );
}
