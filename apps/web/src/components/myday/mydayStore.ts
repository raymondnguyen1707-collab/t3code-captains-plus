import { create } from "zustand";

import {
  type ActivityReport,
  type Assistant,
  type Block,
  type LarkDay,
  type Plan,
  readActivity,
  readDay,
  readLark,
  saveDone,
  saveRoutine,
} from "../companion/companion";
import { dayKey } from "../usageClock/usageClock.logic";

interface MyDay {
  /** Null until the first answer. */
  readonly isOffline: boolean | null;
  /** True once the helper app has answered on this machine. What needs it stays hidden until then. */
  readonly hasCompanion: boolean;
  readonly day: string;
  readonly routine: ReadonlyArray<Block>;
  readonly done: ReadonlyArray<string>;
  readonly plan: Plan | null;
  readonly isPlanBroken: boolean;
  readonly assistant: Assistant | null;
  readonly lark: LarkDay | null;
  readonly activity: ActivityReport | null;
}

const EMPTY_DAY = {
  routine: [],
  done: [],
  plan: null,
  isPlanBroken: false,
  assistant: null,
  lark: null,
  activity: null,
} as const;
// Kept, so a helper that is only restarting does not take its buttons away.
const COMPANION_SEEN_KEY = "t3code:captains:companion:v1";
export const useMyDay = create<MyDay>(() => ({
  isOffline: null,
  hasCompanion: globalThis.localStorage?.getItem(COMPANION_SEEN_KEY) === "1",
  day: "",
  ...EMPTY_DAY,
}));

export type DayTab = "today" | "focus" | "routine" | "memory";
/** The popup of the day. It is opened from its row, and by the assistant. */
export const useDayPopup = create<{ readonly isOpen: boolean; readonly tab: DayTab }>(() => ({
  isOpen: false,
  tab: "today",
}));

/** Reads today again. Lark is slower, so it arrives on its own. */
export async function refreshMyDay(freshLark = false): Promise<void> {
  const day = dayKey(new Date());
  if (useMyDay.getState().day !== day) useMyDay.setState({ day, ...EMPTY_DAY });
  try {
    const [today, activity] = await Promise.all([readDay(day), readActivity(day)]);
    globalThis.localStorage?.setItem(COMPANION_SEEN_KEY, "1");
    useMyDay.setState({ isOffline: false, hasCompanion: true, ...today, activity });
  } catch {
    useMyDay.setState({ isOffline: true });
    return;
  }
  const lark = await readLark(day, freshLark).catch(() => null);
  if (lark && useMyDay.getState().day === day) useMyDay.setState({ lark });
}

export async function markDone(id: string, isDone: boolean): Promise<void> {
  const { day } = useMyDay.getState();
  useMyDay.setState({ done: await saveDone(day, id, isDone) });
}

export async function changeRoutine(routine: ReadonlyArray<Block>): Promise<void> {
  await saveRoutine(routine);
  useMyDay.setState({ routine });
}

export function openDay(tab = useDayPopup.getState().tab): void {
  useDayPopup.setState({ isOpen: true, tab });
  void refreshMyDay();
}
