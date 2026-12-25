import type { ProjectIconColor, ThreadGroup, ThreadId } from "@t3tools/contracts";

import { LOOK_COLORS, SPRITES } from "./threadSprites.ts";

/** The Lucide icon and color of a bot. */
export interface BotLook {
  readonly name: string;
  readonly color: ProjectIconColor;
}

const CAPTAIN_GROUP_PREFIX = "captain-";
export const captainGroupId = (threadId: ThreadId) =>
  `${CAPTAIN_GROUP_PREFIX}${threadId.replace(/[^a-zA-Z0-9_-]/gu, "-")}`.slice(0, 64);

const COLORS = (Object.keys(LOOK_COLORS) as BotLook["color"][]).filter((color) => color !== "gray");

/** A look drawn from the id alone, so a thread keeps it for life, on every screen and device. */
export function lookFor(id: string): BotLook {
  let hash = 0;
  for (const char of id) hash = (Math.imul(hash, 31) + char.codePointAt(0)!) >>> 0;
  /** Ids that end alike barely differ in this hash, so each draw mixes it. */
  const draw = () => {
    hash = (hash + 0x9e3779b9) >>> 0;
    let mixed = Math.imul(hash ^ (hash >>> 16), 0x21f0aaad);
    mixed = Math.imul(mixed ^ (mixed >>> 15), 0x735a2d97);
    return (mixed ^ (mixed >>> 15)) >>> 0;
  };
  const color = COLORS[draw() % COLORS.length]!;
  return { name: SPRITES[draw() % SPRITES.length]!.icon, color };
}

export const lookOf = (group: Pick<ThreadGroup, "id" | "icon">): BotLook =>
  group.icon?.kind === "lucide"
    ? { name: group.icon.name, color: group.icon.color }
    : { name: group.id, color: "indigo" };

/** The bot of a thread. A captain, which leads its own group, keeps the look chosen for it. */
export const threadLook = (
  thread: {
    readonly id: ThreadId;
    readonly group?: Pick<ThreadGroup, "id" | "icon"> | null | undefined;
  },
  chosen?: BotLook,
): BotLook =>
  thread.group?.id === captainGroupId(thread.id)
    ? lookOf(thread.group)
    : (chosen ?? lookFor(thread.id));

const ROWS = new Map(SPRITES.map(({ icon, rows }) => [icon, rows]));

/** The sprite for an icon. One without its own sprite gets one by name. */
export function spriteFor(icon: string): string {
  if (ROWS.has(icon)) return icon;
  let hash = 0;
  for (const char of icon) hash = (Math.imul(hash, 31) + char.codePointAt(0)!) >>> 0;
  return SPRITES[hash % SPRITES.length]!.icon;
}
export const rowsOf = (look: BotLook) => ROWS.get(spriteFor(look.name))!;
