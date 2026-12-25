import { onHello, onWindowMessage, tellWindows } from "~/appWindow";
import type { MessageAppId } from "./messages.logic";
import { NO_MESSAGES, useAppsElsewhere, useMessages } from "./messagesStore";
import type { Workspace } from "./workspace.logic";
import { close, useWorkspace } from "./workspaceStore";

/**
 * A message app signs in once and refuses a second page of itself, so it runs in one window. The
 * others show what is unread, and opening the app in another window moves it there.
 */
interface AppsMessage {
  readonly type: "message-apps";
  readonly apps: ReadonlyArray<MessageAppId>;
  /** Unread counts of these apps. */
  readonly states: ReturnType<typeof useMessages.getState>;
  /** Apps just opened here. Any other window that has them lets go. */
  readonly taken: ReadonlyArray<MessageAppId>;
}

const appsOf = ({ views }: Workspace) =>
  Object.values(views).flatMap((view) => (view.kind === "messages" ? [view.app] : []));
const tell = (taken: AppsMessage["taken"] = []) => {
  const apps = appsOf(useWorkspace.getState());
  const messages = useMessages.getState();
  tellWindows<AppsMessage>({
    type: "message-apps",
    apps,
    states: Object.fromEntries(apps.map((app) => [app, messages[app] ?? NO_MESSAGES])),
    taken,
  });
};

onWindowMessage<AppsMessage>("message-apps", ({ apps, states, taken }, from) => {
  for (const [id, view] of Object.entries(useWorkspace.getState().views))
    if (view.kind === "messages" && taken.includes(view.app)) close(id);
  const before = useAppsElsewhere.getState();
  const here = appsOf(useWorkspace.getState());
  const kept = Object.entries(before).filter(([, window]) => window !== from);
  useAppsElsewhere.setState(
    { ...Object.fromEntries(kept), ...Object.fromEntries(apps.map((app) => [app, from])) },
    true,
  );
  const gone = (Object.keys(before) as MessageAppId[]).filter(
    (app) => before[app] === from && !apps.includes(app) && !here.includes(app),
  );
  useMessages.setState({
    ...Object.fromEntries(gone.map((app) => [app, NO_MESSAGES])),
    ...Object.fromEntries(
      Object.entries(states).filter(([app]) => !here.includes(app as MessageAppId)),
    ),
  });
});

useWorkspace.subscribe((now, before) => {
  if (now.views === before.views) return;
  const had = appsOf(before);
  const has = appsOf(now);
  const taken = has.filter((app) => !had.includes(app));
  if (taken.length > 0 || had.length !== has.length) tell(taken);
});
useMessages.subscribe((now, before) => {
  // What came from another window is not told again.
  if (appsOf(useWorkspace.getState()).some((app) => now[app] !== before[app])) tell();
});
onHello(() => tell());
window.addEventListener("pagehide", () =>
  tellWindows<AppsMessage>({ type: "message-apps", apps: [], states: {}, taken: [] }),
);
tell();
