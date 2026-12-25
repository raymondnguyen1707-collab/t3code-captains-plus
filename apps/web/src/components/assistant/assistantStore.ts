import { create } from "zustand";

import { useMyDay } from "../myday/mydayStore";

/** Why the assistant came up: he called, or the monitor sent him back from a distraction. */
export interface Call {
  readonly id: number;
  readonly from: "user" | { readonly site: string; readonly minutes: number };
}

export const useAssistantCall = create<{ readonly call: Call | null }>(() => ({ call: null }));

let calls = 0;
/** Opens the assistant. A call while it is open counts as a press on its button. */
export function callAssistant(from: Call["from"] = "user"): void {
  if (!useMyDay.getState().assistant) return;
  calls += 1;
  useAssistantCall.setState({ call: { id: calls, from } });
}
export const closeAssistant = () => useAssistantCall.setState({ call: null });
/** The shortcut and the sidebar button: opens it, and closes it when it is already open. */
export function toggleAssistant(): void {
  if (useAssistantCall.getState().call) closeAssistant();
  else callAssistant();
}
