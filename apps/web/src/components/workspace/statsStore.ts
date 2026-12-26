import { create } from "zustand";

import type { ThreadDetailsUsageInput } from "../chat/ThreadDetailsUsage";

export interface ThreadStats extends ThreadDetailsUsageInput {
  readonly cwd: string | null;
}
/** What each open chat knows about its own usage, for the workspace's top bar. */
export const useThreadStats = create<Readonly<Record<string, ThreadStats>>>(() => ({}));
export function noteThreadStats(threadKey: string, stats: ThreadStats) {
  const known = useThreadStats.getState()[threadKey];
  if (JSON.stringify(known) !== JSON.stringify(stats))
    useThreadStats.setState({ [threadKey]: stats });
}
