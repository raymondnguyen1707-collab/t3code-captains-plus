/* oxlint-disable t3code/no-untranslated-copy -- This belongs to a personal fork and is Vietnamese by design. */
import type { Entry } from "@t3tools/shared/dayPlan";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { GestureDetector, usePanGesture } from "react-native-gesture-handler";
import Animated, {
  Easing,
  type SharedValue,
  useAnimatedProps,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import Svg, { Circle, Line, Path, Text as SvgText } from "react-native-svg";

import { MOTION } from "./light";
import { tap, useLight, Words } from "./parts";
import { type HourUse, hourUnder } from "./rhythm.logic";

const AnimatedLine = Animated.createAnimatedComponent(Line);
const SIZE = 392;
const CENTER = SIZE / 2;
const BAR_END = 148;
const RIM = 164;
const angle = (hour: number) => (hour / 24) * 2 * Math.PI - Math.PI / 2;
const on = (radius: number, hour: number) =>
  [CENTER + Math.cos(angle(hour)) * radius, CENTER + Math.sin(angle(hour)) * radius] as const;

function arc(from: number, to: number): string {
  const [x, y] = on(RIM, from + 0.08);
  const [toX, toY] = on(RIM, to - 0.08);
  return `M${x} ${y}A${RIM} ${RIM} 0 ${to - from > 12 ? 1 : 0} 1 ${toX} ${toY}`;
}

/** The phone's day as a 24-hour clock. A finger on the ring reads one hour. */
export function HourRing(props: {
  readonly hours: ReadonlyArray<HourUse>;
  readonly entries: ReadonlyArray<Entry>;
  readonly width: number;
}) {
  const { palette, hour } = useLight();
  const { hours, entries, width } = props;
  const [chosen, setChosen] = useState<number | null>(null);
  const shown = chosen ?? Math.floor(hour);
  const most = Math.max(20, ...hours.map(({ minutes }) => minutes));
  const drawn = useSharedValue(0);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- the ring draws itself once
  useEffect(() => {
    drawn.set(withTiming(1, { duration: MOTION.draw, easing: Easing.out(Easing.poly(4)) }));
  }, [drawn]);
  const scale = Math.min(1, width / SIZE);
  const size = SIZE * scale;
  const choose = (next: number) => {
    if (next === shown) return;
    tap("selection");
    setChosen(next);
  };
  const scrub = usePanGesture({
    minDistance: 0,
    runOnJS: true,
    onUpdate: ({ x, y }) => choose(hourUnder(x - size / 2, y - size / 2)),
  });
  const text = (at: number) => `${hours[at]!.minutes} phút, lúc ${at} giờ`;
  return (
    <GestureDetector gesture={scrub}>
      <View
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel="Điện thoại theo giờ"
        accessibilityValue={{ text: text(shown) }}
        accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
        onAccessibilityAction={({ nativeEvent }) =>
          setChosen((shown + (nativeEvent.actionName === "increment" ? 1 : 23)) % 24)
        }
        style={{ width: size, height: size, alignSelf: "center" }}
      >
        <Svg width={size} height={size} viewBox={`0 0 ${SIZE} ${SIZE}`} fill="none">
          <Circle cx={CENTER} cy={CENTER} r={RIM} stroke={palette.ink} opacity={0.14} />
          {entries
            .filter(({ kind }) => kind === "focus")
            .map(({ id, from, to }) => (
              <Path
                key={id}
                d={arc(from / 60, to / 60)}
                stroke={palette.ink}
                strokeWidth={5}
                strokeLinecap="round"
              />
            ))}
          {hours.map(({ at, minutes, distracted }) => (
            <Bar
              key={at}
              at={at}
              length={6 + (minutes / most) * 62}
              color={distracted * 2 > minutes ? palette.sun : palette.ink}
              opacity={at === shown ? 1 : 0.28 + 0.5 * (minutes / most)}
              thickness={at === shown ? 13 : 9}
              drawn={drawn}
            />
          ))}
          {[0, 6, 12, 18].map((at) => {
            const [x, y] = on(181, at);
            return (
              <SvgText
                key={at}
                x={x}
                y={y + 5}
                fill={palette.muted}
                fontSize={13}
                fontWeight="600"
                textAnchor="middle"
              >
                {String(at)}
              </SvgText>
            );
          })}
        </Svg>
        <View
          pointerEvents="none"
          style={{ position: "absolute", inset: 0, alignItems: "center", justifyContent: "center" }}
        >
          <Words kind="number" style={{ fontSize: 46, lineHeight: 50 }}>
            {String(hours[shown]!.minutes)}
          </Words>
          <Words kind="small" tone="muted">{`phút, lúc ${shown} giờ`}</Words>
        </View>
      </View>
    </GestureDetector>
  );
}

function Bar(props: {
  readonly at: number;
  readonly length: number;
  readonly color: string;
  readonly opacity: number;
  readonly thickness: number;
  readonly drawn: SharedValue<number>;
}) {
  const { at, length, drawn } = props;
  const [endX, endY] = on(BAR_END, at + 0.5);
  const turn = angle(at + 0.5);
  const animated = useAnimatedProps(() => {
    const radius = BAR_END - length * drawn.get();
    return { x1: CENTER + Math.cos(turn) * radius, y1: CENTER + Math.sin(turn) * radius };
  });
  return (
    <AnimatedLine
      animatedProps={animated}
      x2={endX}
      y2={endY}
      stroke={props.color}
      strokeWidth={props.thickness}
      strokeLinecap="round"
      opacity={props.opacity}
    />
  );
}
