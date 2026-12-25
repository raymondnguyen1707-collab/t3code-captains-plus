import { useIsFocused } from "@react-navigation/native";
import { useEffect, useState } from "react";

const CLOCK_MS = 30_000;
/** The time, kept while the screen is open. */
export function useNow(): Date {
  const isOpen = useIsFocused();
  const [now, setNow] = useState(() => new Date());
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- a clock
  useEffect(() => {
    if (!isOpen) return;
    const tick = () => setNow(new Date());
    const first = setTimeout(tick, 0);
    const clock = setInterval(tick, CLOCK_MS);
    return () => {
      clearTimeout(first);
      clearInterval(clock);
    };
  }, [isOpen]);
  return now;
}
