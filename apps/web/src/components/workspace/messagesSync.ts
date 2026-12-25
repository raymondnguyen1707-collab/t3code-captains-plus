import { create } from "zustand";

import { onHello, onWindowMessage, tellWindows, useIsLeadWindow } from "~/appWindow";
import type { MessageAppId } from "./messages.logic";
import {
  hideMessages,
  NO_MESSAGES,
  useConnected,
  useMessages,
  useMessageWindow,
} from "./messagesStore";

/**
 * A message app refuses a second page of itself, so its page runs in one app window: the one it was
 * last opened in, else the lead. The others show what is unread.
 */
interface AppsMessage {
  readonly type: "message-apps";
  /** Apps that were opened in this window, and so run in it. */
  readonly taken: ReadonlyArray<MessageAppId>;
}
interface StatesMessage {
  readonly type: "message-states";
  readonly states: ReturnType<typeof useMessages.getState>;
}
type Windows = Readonly<Partial<Record<MessageAppId, string>>>;

const useTaken = create<ReadonlyArray<MessageAppId>>(() => []);
/** Which other window took an app, by app. */
export const useAppsElsewhere = create<Windows>(() => ({}));
const withoutWindow = (windows: Windows, id: string): Windows =>
  Object.fromEntries(Object.entries(windows).filter(([, window]) => window !== id));

const runsHere = (
  app: MessageAppId,
  isLead: boolean,
  taken: ReadonlyArray<MessageAppId>,
  elsewhere: Windows,
) => taken.includes(app) || (isLead && elsewhere[app] === undefined);
/** The connected apps whose page is in this window. */
export function useAppsHere(): ReadonlyArray<MessageAppId> {
  const isLead = useIsLeadWindow();
  const taken = useTaken();
  const elsewhere = useAppsElsewhere();
  return useConnected().filter((app) => runsHere(app, isLead, taken, elsewhere));
}

const tellTaken = () =>
  tellWindows<AppsMessage>({ type: "message-apps", taken: useTaken.getState() });

useMessageWindow.subscribe(({ app }) => {
  if (app === null || useTaken.getState().includes(app)) return;
  useTaken.setState((taken) => [...taken, app], true);
  useAppsElsewhere.setState(({ [app]: _, ...rest }) => rest, true);
  tellTaken();
});
onWindowMessage<AppsMessage>("message-apps", ({ taken }, from) => {
  useAppsElsewhere.setState(
    (windows) => ({
      ...withoutWindow(windows, from),
      ...Object.fromEntries(taken.map((app) => [app, from])),
    }),
    true,
  );
  if (!useTaken.getState().some((app) => taken.includes(app))) return;
  useTaken.setState((own) => own.filter((app) => !taken.includes(app)), true);
  const { app } = useMessageWindow.getState();
  if (app !== null && taken.includes(app)) hideMessages();
});

let isHearing = false;
onWindowMessage<StatesMessage>("message-states", ({ states }) => {
  isHearing = true;
  useMessages.setState(states);
  isHearing = false;
});
useMessages.subscribe((states) => {
  if (!isHearing) tellWindows<StatesMessage>({ type: "message-states", states });
});

onHello((from) => {
  // A window that starts again has taken nothing yet.
  useAppsElsewhere.setState((windows) => withoutWindow(windows, from), true);
  tellTaken();
  tellWindows<StatesMessage>({
    type: "message-states",
    states: Object.fromEntries(
      useConnected.getState().map((app) => [app, useMessages.getState()[app] ?? NO_MESSAGES]),
    ),
  });
});
window.addEventListener("pagehide", () =>
  tellWindows<AppsMessage>({ type: "message-apps", taken: [] }),
);
