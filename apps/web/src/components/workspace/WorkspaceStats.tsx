/* oxlint-disable t3code/no-untranslated-copy -- This page belongs to a personal fork and is Vietnamese by design. */
import { useAtomValue } from "@effect/atom-react";
import { scopedThreadKey, scopeThreadRef } from "@t3tools/client-runtime/environment";
import { GaugeIcon } from "lucide-react";

import { primaryEnvironmentIdAtom } from "~/state/primaryEnvironment";
import { ThreadDetailsMachineLoad } from "../chat/ThreadDetailsMachineLoad";
import { ThreadDetailsContext, ThreadDetailsUsage } from "../chat/ThreadDetailsUsage";
import { Button } from "../ui/button";
import { Popover, PopoverPopup, PopoverTrigger } from "../ui/popover";
import { useThreadStats } from "./statsStore";
import { focusedOf } from "./workspace.logic";
import { useWorkspace } from "./workspaceStore";

/** Context and limits of the thread panel in use, and the load of its machine. */
export function WorkspaceStats() {
  return (
    <Popover>
      <PopoverTrigger
        render={
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label="Thông số"
            className="shrink-0 [-webkit-app-region:no-drag]"
          />
        }
      >
        <GaugeIcon />
      </PopoverTrigger>
      <PopoverPopup align="end" className="w-80">
        <Stats />
      </PopoverPopup>
    </Popover>
  );
}

function Stats() {
  const thread = useWorkspace((state) => {
    const id = focusedOf(state);
    const view = id === null ? undefined : state.views[id];
    return view?.kind === "thread" ? view : null;
  });
  const primary = useAtomValue(primaryEnvironmentIdAtom);
  const stats = useThreadStats((state) =>
    thread
      ? state[scopedThreadKey(scopeThreadRef(thread.environmentId, thread.threadId))]
      : undefined,
  );
  const environmentId = thread?.environmentId ?? primary;
  if (environmentId === null) return null;
  return (
    <div className="flex flex-col gap-3">
      {stats?.contextWindow ? <ThreadDetailsContext usage={stats.contextWindow} /> : null}
      <ThreadDetailsMachineLoad environmentId={environmentId} />
      {thread && stats ? (
        <ThreadDetailsUsage {...stats} environmentId={thread.environmentId} />
      ) : null}
    </div>
  );
}
