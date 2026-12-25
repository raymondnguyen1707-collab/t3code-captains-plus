import { writeLocalStorageValue } from "../../hooks/useLocalStorage";
import { getDocumentActivity } from "../../lib/documentActivity";
import { useThreadPopoutStore } from "../../threadPopoutStore";
import { addUse, EMPTY_LOG, TICK_MS, tickSeconds, UsageLog } from "./usageClock.logic";

export const USAGE_LOG_KEY = "t3code:usage-clock:v1";

const INTERACTIONS = ["keydown", "pointerdown", "pointermove", "wheel"] as const;

let isStarted = false;

/** Counts the time the user spends in the app, on this device. Thread pop-outs count as the app. */
export function startUsageTracker(): void {
  if (isStarted) return;
  isStarted = true;
  let lastTickAt = Date.now();
  let lastInteractionAt = lastTickAt;
  const onInteraction = () => {
    lastInteractionAt = Date.now();
  };
  const watched = new WeakSet<Window>();
  const watch = (view: Window) => {
    if (watched.has(view)) return;
    watched.add(view);
    for (const type of INTERACTIONS)
      view.addEventListener(type, onInteraction, { capture: true, passive: true });
  };
  watch(window);
  useThreadPopoutStore.subscribe(({ popouts }) => {
    for (const popout of popouts) watch(popout.window);
  });

  window.setInterval(() => {
    const now = Date.now();
    const views = [
      window,
      ...useThreadPopoutStore.getState().popouts.map((popout) => popout.window),
    ];
    const seconds = tickSeconds({
      elapsedMs: now - lastTickAt,
      sinceInteractionMs: now - lastInteractionAt,
      focused: views.some((view) => {
        const activity = getDocumentActivity(view);
        return activity.visible && activity.focused;
      }),
    });
    lastTickAt = now;
    if (seconds > 0)
      writeLocalStorageValue<UsageLog, UsageLog>(
        USAGE_LOG_KEY,
        (log) => addUse(log, new Date(now), seconds),
        EMPTY_LOG,
        UsageLog,
      );
  }, TICK_MS);
}
