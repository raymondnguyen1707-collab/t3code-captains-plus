/** The app has one light, the sun at the real time of day. Everything here follows from the hour. */
export interface Palette {
  readonly isNight: boolean;
  readonly bg: string;
  readonly ink: string;
  readonly muted: string;
  readonly card: string;
  readonly line: string;
  readonly fill: string;
  /** A switch that is off, visible under a white thumb. */
  readonly track: string;
  readonly glass: string;
  /** The one accent: it waits for him, or it distracts him. */
  readonly sun: string;
  readonly onSun: string;
  readonly sunText: string;
}
const DAY: Palette = {
  isNight: false,
  bg: "#eceef0",
  ink: "#14171a",
  muted: "#5c6369",
  card: "#ffffff",
  line: "rgba(20,23,26,0.09)",
  fill: "rgba(20,23,26,0.06)",
  track: "#c3c8cd",
  glass: "rgba(255,255,255,0.72)",
  sun: "#ff7a2f",
  onSun: "#1c0e04",
  sunText: "#b8430a",
};
const NIGHT: Palette = {
  isNight: true,
  bg: "#0c0f13",
  ink: "#f1f3f4",
  muted: "#929aa2",
  card: "#181c21",
  line: "rgba(255,255,255,0.09)",
  fill: "rgba(255,255,255,0.08)",
  track: "#3a4149",
  glass: "rgba(38,43,49,0.72)",
  sun: "#ff7a2f",
  onSun: "#1c0e04",
  sunText: "#ff9a5e",
};

export const hourOf = (date: Date) => date.getHours() + date.getMinutes() / 60;
/** The same edges as BotStage.swift, so a bot's shadow and the screen turn together. */
export const isNightAt = (hour: number) => hour < 6 || hour >= 18.7;
export const paletteAt = (hour: number): Palette => (isNightAt(hour) ? NIGHT : DAY);

const channels = (hex: string) => [1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16));
export function mix(from: string, to: string, part: number): string {
  const end = channels(to);
  return `#${channels(from)
    .map((value, i) =>
      Math.round(value + (end[i]! - value) * part)
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;
}

/** Hour, the top of the sky, the horizon. */
const SKY = [
  [0, "#10151e", "#0c0f13"],
  [5.99, "#2a3247", "#1a1f2a"],
  [6, "#f0b48f", "#e8ddd8"],
  [9, "#bcd3e6", "#e6ebef"],
  [13, "#c5d9e8", "#eceef0"],
  [16.5, "#efc79a", "#eee4dc"],
  [18.69, "#e07f52", "#e6c9bd"],
  [18.7, "#3a3a5c", "#191d28"],
  [21, "#151b28", "#0c0f13"],
  [24, "#10151e", "#0c0f13"],
] as const;
export function skyAt(hour: number): readonly [top: string, horizon: string] {
  const at = Math.min(23.999, Math.max(0, hour));
  const next = SKY.findIndex(([start]) => start > at);
  const [from, top, horizon] = SKY[next - 1]!;
  const [to, nextTop, nextHorizon] = SKY[next]!;
  const part = (at - from) / (to - from);
  return [mix(top, nextTop, part), mix(horizon, nextHorizon, part)];
}

/** Measured on the apps he likes: a tab snaps, a shared shape moves, a pill flips, a ring draws. */
export const MOTION = { snap: 160, move: 380, flip: 220, draw: 1250 } as const;

const FIRST_HOUR = 6;
const LAST_HOUR = 22;
/** The path of the sun over the day, for a screen of this width. */
export function sunPath(width: number, horizon: number) {
  const x = (hour: number) => 28 + ((hour - FIRST_HOUR) / (LAST_HOUR - FIRST_HOUR)) * (width - 56);
  const y = (hour: number) => {
    const height = Math.cos(((hour - 12.25) / 12.6) * Math.PI);
    return horizon - 56 * height - 20 * height * height;
  };
  const clamp = (hour: number) => Math.min(LAST_HOUR, Math.max(FIRST_HOUR, hour));
  return {
    at: (hour: number) => ({ x: x(clamp(hour)), y: y(clamp(hour)) }),
    line: (from: number, to: number) => {
      const [start, end] = [clamp(from), clamp(to)];
      const steps = Math.max(1, Math.ceil((end - start) * 6));
      let path = "";
      for (let i = 0; i <= steps; i += 1) {
        const hour = start + ((end - start) * i) / steps;
        path += `${i === 0 ? "M" : "L"}${x(hour).toFixed(1)} ${y(hour).toFixed(1)}`;
      }
      return path;
    },
  };
}
