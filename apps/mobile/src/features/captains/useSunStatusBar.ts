import { useEffect, useState } from "react";

import { hourOf, isNightAt } from "./light";

const PAGES: ReadonlyArray<string> = ["today", "agents", "brain", "rhythm"];
const CLOCK_MS = 30_000;
const isNightNow = () => isNightAt(hourOf(new Date()));

/** The color of the clock over the four main screens, which follow the sun and not the phone. Null elsewhere. */
export function useSunStatusBar(workspace: {
  readonly settingsOpen: boolean;
  readonly state: { readonly selectedTab: string };
}): "light" | "dark" | null {
  // Only the turn of day and night draws the workspace again, not every minute.
  const [isNight, setIsNight] = useState(isNightNow);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- a clock
  useEffect(() => {
    const clock = setInterval(() => setIsNight(isNightNow()), CLOCK_MS);
    return () => clearInterval(clock);
  }, []);
  if (workspace.settingsOpen || !PAGES.includes(workspace.state.selectedTab)) return null;
  return isNight ? "light" : "dark";
}
