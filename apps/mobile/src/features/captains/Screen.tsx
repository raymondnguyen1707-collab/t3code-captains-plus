import { type ReactNode, use } from "react";
import { type RefreshControlProps, View } from "react-native";
import type { ReactElement } from "react";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";

import {
  NativeScrollEdgeEffectsContext,
  NativeScrollView as ScrollView,
} from "../../native/NativeScrollViewMarker";
import { WorkspaceTabsContext } from "../layout/workspace/WorkspaceTabsContext";
import { hourOf, skyAt } from "./light";
import { Light, useLight, Words } from "./parts";

/** One of the four main screens: the light of the hour, a headline, and room for the dock. */
export function Screen(props: {
  readonly now: Date;
  readonly title?: string;
  readonly detail?: string;
  readonly trailing?: ReactNode;
  /** Drawn behind the content, across the whole screen. */
  readonly backdrop?: ReactNode;
  readonly hasSky?: boolean;
  readonly isScrolling?: boolean;
  readonly refreshControl?: ReactElement<RefreshControlProps>;
  readonly children: ReactNode;
}) {
  return (
    <Light hour={hourOf(props.now)}>
      <Body {...props} />
    </Light>
  );
}

/** iOS would blur the headline, which starts right below the clock. `Ceiling` does the work instead. */
const NO_EDGES = { top: "hidden", bottom: "hidden", left: "hidden", right: "hidden" } as const;

function Body(props: Parameters<typeof Screen>[0]) {
  const { palette, hour } = useLight();
  const insets = useSafeAreaInsets();
  const bottom = Math.max(use(WorkspaceTabsContext)?.bottomClearance ?? 0, 116);
  const room = { paddingTop: insets.top + 12, paddingBottom: bottom, paddingHorizontal: 16 };
  const content = (
    <>
      {props.title === undefined ? null : (
        <View
          style={{
            flexDirection: "row",
            alignItems: "flex-start",
            gap: 8,
            paddingLeft: 8,
            marginBottom: 14,
          }}
        >
          <View style={{ flex: 1 }}>
            <Words kind="title" accessibilityRole="header">
              {props.title}
            </Words>
            {props.detail ? (
              <Words tone="muted" style={{ marginTop: 5 }}>
                {props.detail}
              </Words>
            ) : null}
          </View>
          {props.trailing}
        </View>
      )}
      {props.children}
    </>
  );
  return (
    <View style={{ flex: 1, backgroundColor: palette.bg }}>
      {props.hasSky ? <Sky hour={hour} floor={palette.bg} /> : null}
      {props.backdrop}
      {props.isScrolling ? (
        <NativeScrollEdgeEffectsContext value={NO_EDGES}>
          <ScrollView
            style={{ flex: 1 }}
            contentInsetAdjustmentBehavior="never"
            showsVerticalScrollIndicator={false}
            contentContainerStyle={room}
            {...(props.refreshControl ? { refreshControl: props.refreshControl } : {})}
          >
            {content}
          </ScrollView>
          <Ceiling color={props.hasSky ? skyAt(hour)[0] : palette.bg} height={insets.top + 14} />
          <Floor color={palette.bg} />
        </NativeScrollEdgeEffectsContext>
      ) : (
        <View pointerEvents="box-none" style={[{ flex: 1 }, room]}>
          {content}
        </View>
      )}
    </View>
  );
}

/** What scrolls up fades out below the clock. At rest nothing lies under it. */
const Ceiling = ({ color, height }: { readonly color: string; readonly height: number }) => (
  <Svg
    pointerEvents="none"
    width="100%"
    height={height}
    style={{ position: "absolute", top: 0, left: 0, right: 0 }}
  >
    <Defs>
      <LinearGradient id="ceiling" x1="0" y1="0" x2="0" y2="1">
        <Stop offset="0" stopColor={color} />
        <Stop offset="0.72" stopColor={color} stopOpacity={0.94} />
        <Stop offset="1" stopColor={color} stopOpacity={0} />
      </LinearGradient>
    </Defs>
    <Rect width="100%" height={height} fill="url(#ceiling)" />
  </Svg>
);

const FLOOR_HEIGHT = 130;
/** The page sinks into its own color under the dock, so the tab names stay readable. */
const Floor = ({ color }: { readonly color: string }) => (
  <Svg
    pointerEvents="none"
    width="100%"
    height={FLOOR_HEIGHT}
    style={{ position: "absolute", bottom: 0, left: 0, right: 0 }}
  >
    <Defs>
      <LinearGradient id="floor" x1="0" y1="0" x2="0" y2="1">
        <Stop offset="0" stopColor={color} stopOpacity={0} />
        <Stop offset="0.55" stopColor={color} stopOpacity={0.9} />
        <Stop offset="1" stopColor={color} />
      </LinearGradient>
    </Defs>
    <Rect width="100%" height={FLOOR_HEIGHT} fill="url(#floor)" />
  </Svg>
);

const SKY_HEIGHT = 430;
export function Sky(props: { readonly hour: number; readonly floor: string }) {
  const [top, horizon] = skyAt(props.hour);
  return (
    <Svg
      pointerEvents="none"
      width="100%"
      height={SKY_HEIGHT}
      style={{ position: "absolute", top: 0, left: 0, right: 0 }}
    >
      <Defs>
        <LinearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={top} />
          <Stop offset="0.62" stopColor={horizon} />
          <Stop offset="1" stopColor={props.floor} />
        </LinearGradient>
      </Defs>
      <Rect width="100%" height={SKY_HEIGHT} fill="url(#sky)" />
    </Svg>
  );
}
