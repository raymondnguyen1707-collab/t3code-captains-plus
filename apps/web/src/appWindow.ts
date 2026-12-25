import { create } from "zustand";

/**
 * The desktop app can show the whole app in several windows. They share the server, the drafts and
 * the settings, as browser tabs do. This says which window this is, and what each may do.
 */
const bridge = typeof window === "undefined" ? undefined : window.desktopBridge?.appWindow;
const own = bridge?.getState() ?? null;

/** False on the web and in desktop builds that have a single app window. */
export const appWindowsSupported = own !== null;
const OWN_ID = own?.id ?? "main";
const OWN_KEY = /@(window-\d+)$/;

/** Where this window keeps a layout of its own. The first window keeps the plain key. */
export const windowKey = (key: string): string => (OWN_ID === "main" ? key : `${key}@${OWN_ID}`);

export function forgetClosedWindows(storage: Storage, knownIds: ReadonlyArray<string>): void {
  for (const key of Object.keys(storage)) {
    const id = OWN_KEY.exec(key)?.[1];
    if (id !== undefined && !knownIds.includes(id)) storage.removeItem(key);
  }
}
if (own !== null) forgetClosedWindows(localStorage, own.knownIds);

const useLead = create<{ readonly isLead: boolean }>(() => ({ isLead: own?.isLead ?? true }));
bridge?.onLead(() => useLead.setState({ isLead: true }));
/** Whether this window does what must happen once, such as running the threads' browser tabs. */
export const isLeadWindow = () => useLead.getState().isLead;
export const useIsLeadWindow = () => useLead((state) => state.isLead);

export async function openAppWindow(path?: string): Promise<void> {
  await bridge?.open(path);
}

/** The desktop keeps the client settings in a file, which has no event of its own for a change. */
export const onOtherWindowClientSettings = (listener: () => void): (() => void) =>
  bridge?.onClientSettingsChanged(listener) ?? (() => {});

type Payload = { readonly type: string };
type Listener = (payload: never, from: string) => void;
const listeners = new Map<string, Set<Listener>>();
const channel =
  appWindowsSupported && typeof BroadcastChannel !== "undefined"
    ? new BroadcastChannel("t3code:app-windows")
    : null;
channel?.addEventListener(
  "message",
  ({ data }: MessageEvent<{ from: string; payload: Payload }>) => {
    for (const listener of listeners.get(data.payload.type) ?? [])
      listener(data.payload as never, data.from);
  },
);

/** Tells the other app windows. A window never hears itself. */
export function tellWindows<P extends Payload>(payload: P): void {
  // oxlint-disable-next-line unicorn/require-post-message-target-origin -- a BroadcastChannel only reaches its own origin and takes no target
  channel?.postMessage({ from: OWN_ID, payload });
}
export function onWindowMessage<P extends Payload>(
  type: P["type"],
  listener: (payload: P, from: string) => void,
): void {
  const known = listeners.get(type) ?? new Set();
  known.add(listener as Listener);
  listeners.set(type, known);
}

interface FocusMessage {
  readonly type: "focus";
  readonly hasFocus: boolean;
}
/** Sent by a window that has just loaded and knows nothing of the others. */
interface HelloMessage {
  readonly type: "hello";
}
const focusedElsewhere = new Set<string>();
if (channel !== null) {
  const tellFocus = (hasFocus: boolean) => tellWindows<FocusMessage>({ type: "focus", hasFocus });
  onWindowMessage<FocusMessage>("focus", ({ hasFocus }, from) => {
    if (hasFocus) focusedElsewhere.add(from);
    else focusedElsewhere.delete(from);
  });
  window.addEventListener("focus", () => {
    // Only one window has the focus, also when another one died without a word.
    focusedElsewhere.clear();
    tellFocus(true);
  });
  window.addEventListener("blur", () => tellFocus(false));
  window.addEventListener("pagehide", () => tellFocus(false));
  onHello((from) => {
    focusedElsewhere.delete(from);
    if (document.hasFocus()) tellFocus(true);
  });
  tellWindows<HelloMessage>({ type: "hello" });
  if (document.hasFocus()) tellFocus(true);
}
export function onHello(listener: (from: string) => void): void {
  onWindowMessage<HelloMessage>("hello", (_, from) => listener(from));
}

/** Every window hears of the same events. The one in use answers, else the lead. */
export const answersHere = (): boolean =>
  !appWindowsSupported || document.hasFocus() || (isLeadWindow() && focusedElsewhere.size === 0);
