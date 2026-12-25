import type { Entry } from "@t3tools/shared/dayPlan";
import Svg, { Circle, Path } from "react-native-svg";

import { skyAt, sunPath } from "./light";
import { useLight } from "./parts";

const HEIGHT = 214;
const HORIZON = 156;

/** The day as the sun's path: the sun stands at this minute, the thick parts are deep work. */
export function DayCurve(props: {
  readonly entries: ReadonlyArray<Entry>;
  readonly width: number;
}) {
  const { palette, hour } = useLight();
  const { at, line } = sunPath(props.width, HORIZON);
  const sun = at(hour);
  return (
    <Svg
      width={props.width}
      height={HEIGHT}
      fill="none"
      strokeLinecap="round"
      style={{ marginHorizontal: -16 }}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Path
        d={`M0 ${HORIZON}H${props.width}`}
        stroke={palette.ink}
        strokeWidth={0.75}
        opacity={0.16}
      />
      <Path d={line(6, 22)} stroke={palette.ink} strokeWidth={1.5} opacity={0.3} />
      {props.entries
        .filter(({ kind }) => kind === "focus")
        .map(({ id, from, to }) => (
          <Path
            key={id}
            d={line(from / 60, to / 60)}
            stroke={palette.ink}
            strokeWidth={5}
            opacity={hour * 60 >= to ? 0.35 : 0.9}
          />
        ))}
      <Circle
        cx={sun.x}
        cy={sun.y}
        r={26}
        fill={palette.isNight ? "#dfe6f2" : palette.sun}
        opacity={0.18}
      />
      <Circle cx={sun.x} cy={sun.y} r={14} fill={palette.isNight ? "#e9edf4" : palette.sun} />
      {palette.isNight ? (
        <Circle cx={sun.x + 5} cy={sun.y - 4} r={12} fill={skyAt(hour)[0]} />
      ) : null}
    </Svg>
  );
}
