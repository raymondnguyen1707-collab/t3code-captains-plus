import { useArtwork } from "../../personalArtwork";
import { spriteFor } from "@t3tools/shared/threadBots";
import type { CSSProperties } from "react";

import { portraitByIcon } from "./portraits";
import { cn } from "~/lib/utils";
import "./captains.css";
import { AVENGER_SPRITES, LOOK_COLORS, SPRITES } from "./sprites";
import type { CaptainLook } from "./captains.logic";

const GRID = 14;

function pixelPath(rows: ReadonlyArray<string>, mark: string): string {
  let path = "";
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      if (row[x] !== mark) continue;
      const start = x;
      while (row[x + 1] === mark) x++;
      path += `M${start} ${y}h${x - start + 1}v1h-${x - start + 1}z`;
    }
  });
  return path;
}

const BADGES = {
  idle: ["#acb9c9", "M11 9.7v1.5l1 .6"],
  thinking: ["#d7afff", "M9.7 11h.01M11 11h.01M12.3 11h.01"],
  working: ["#67dcff", "M11.5 9.5 10 11h2l-1.5 1.5"],
  done: ["#72e5a0", "M9.6 11l1 1 1.9-2"],
  failed: ["#ff8989", "M10 10l2 2m0-2-2 2"],
} as const;

const PATHS = new Map(
  [...SPRITES, ...AVENGER_SPRITES].map(({ icon, rows }) => [
    icon,
    { armor: pixelPath(rows, "m"), body: pixelPath(rows, "#"), eyes: pixelPath(rows, "o") },
  ]),
);

export type Mood = "awake" | "working" | "attention" | "asleep";

export function PixelAvatar(props: {
  look: CaptainLook;
  status?: keyof typeof BADGES;
  className?: string;
  /** What the creature acts out. Without one it stands still. */
  mood?: Mood | undefined;
}) {
  const portrait = portraitByIcon.get(props.look.name);
  const src =
    useArtwork((state) => state.urls.get("portraits/" + props.look.name + ".webp")) ??
    portrait?.src;
  const sprite = spriteFor(props.look.name);
  const paths = PATHS.get(sprite)!;
  const suit = AVENGER_SPRITES.find(({ icon }) => icon === sprite);
  const badge = props.status ? BADGES[props.status] : undefined;
  // Different creatures blink at different times.
  const delay = -((props.look.name.length * 7 + props.look.color.length * 11) % 60) / 10;
  return (
    <svg
      aria-hidden
      viewBox={`0 0 ${GRID} ${GRID}`}
      shapeRendering={portrait?.src ? "geometricPrecision" : "crispEdges"}
      data-captain-avatar=""
      data-suit={portrait?.icon ?? suit?.icon}
      data-mood={props.mood}
      className={cn("size-8 shrink-0", props.className)}
      style={{ "--captain-delay": `${delay}s` } as CSSProperties}
    >
      {src ? (
        <>
          <circle cx="7" cy="7" r="6.85" fill={LOOK_COLORS[props.look.color]} />
          <image
            href={src}
            x=".7"
            y=".7"
            width="12.6"
            height="12.6"
            clipPath="circle(6.2px at 7px 7px)"
          />
          <circle
            cx="7"
            cy="7"
            r="6.15"
            stroke="var(--color-slate-950)"
            strokeWidth=".34"
            fill="none"
          />
        </>
      ) : (
        <>
          <path d={paths.body} fill={LOOK_COLORS[props.look.color]} />
          {suit && <path d={paths.armor} fill={suit.metal} />}
          <path data-captain-eyes="" d={paths.eyes} fill="var(--color-white)" />
        </>
      )}
      {badge && (
        <g transform="translate(-8 0)">
          <g
            key={props.status}
            data-bot-status={props.status}
            data-signal-motion={props.mood ? "" : undefined}
            shapeRendering="geometricPrecision"
          >
            <circle
              cx="11"
              cy="11"
              r="2.7"
              fill={badge[0]}
              stroke="var(--color-slate-950, #020617)"
              strokeWidth=".5"
            />
            <path
              d={badge[1]}
              fill="none"
              stroke="var(--color-slate-950, #020617)"
              strokeWidth=".82"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>
        </g>
      )}
    </svg>
  );
}
