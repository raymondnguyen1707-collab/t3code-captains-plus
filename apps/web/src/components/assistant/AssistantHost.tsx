import { answersHere } from "~/appWindow";
import { useEffect, useEffectEvent } from "react";

import { VIEWS } from "../captains/CustomizePanel";
import { useSidebarOptions } from "../captains/sidebarOptions";
import { waitForRing } from "../companion/companion";
import { useMyDay } from "../myday/mydayStore";
import { callAssistant, toggleAssistant, useAssistantCall } from "./assistantStore";
import { useActions } from "./useActions";
import { VoiceStage } from "./voice/VoiceStage";

const RETRY_MS = 5_000;
/** A ring that waited longer than this was not meant for a window that has just opened. */
const FRESH_SECONDS = 5;

/** Ctrl+D calls the assistant and sends it away, and ⌥1, ⌥2… open the tabs. */
export function AssistantHost() {
  const call = useAssistantCall((state) => state.call);
  const assistant = useMyDay((state) => state.assistant);
  const { options } = useSidebarOptions();
  const act = useActions();

  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (event.metaKey || event.shiftKey) return;
    // A terminal has its own use for these keys: there Ctrl+D ends the input.
    const isInTerminal = event.target instanceof Element && event.target.closest(".xterm") !== null;
    if (event.ctrlKey && !event.altKey && event.code === "KeyD") {
      if (isInTerminal || !assistant) return;
      event.preventDefault();
      event.stopPropagation();
      if (!event.repeat) toggleAssistant();
      return;
    }
    if (!event.altKey || event.ctrlKey || event.repeat || isInTerminal) return;
    const digit = /^Digit([1-9])$/.exec(event.code)?.[1];
    const view = VIEWS.filter(({ value }) => !options.hiddenViews.includes(value))[
      Number(digit) - 1
    ];
    if (!view) return;
    event.preventDefault();
    event.stopPropagation();
    void act({ do: "open", screen: view.value, detail: null });
  });
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- listens for the shortcuts while the app is open
  useEffect(() => {
    const listener = (event: KeyboardEvent) => onKey(event);
    window.addEventListener("keydown", listener, true);
    return () => window.removeEventListener("keydown", listener, true);
  }, []);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- the helper app holds the shortcut that works outside T3
  useEffect(() => {
    let isOver = false;
    const follow = async () => {
      let after = -1;
      while (!isOver) {
        try {
          const { n, secondsAgo, distraction } = await waitForRing(after);
          if (isOver) return;
          if (answersHere() && n !== after && secondsAgo !== null && secondsAgo < FRESH_SECONDS) {
            if (distraction) callAssistant(distraction);
            else toggleAssistant();
          }
          after = n;
        } catch {
          await new Promise((resolve) => window.setTimeout(resolve, RETRY_MS));
        }
      }
    };
    void follow();
    return () => {
      isOver = true;
    };
  }, []);

  return call && assistant ? <VoiceStage assistant={assistant} call={call} /> : null;
}
