import { windowKey } from "~/appWindow";
import { scopedThreadKey } from "@t3tools/client-runtime/environment";
import type { ScopedThreadRef } from "@t3tools/contracts";
import { useEffect } from "react";

import { openUrlInPreview } from "~/browser/openFileInPreview";
import {
  previewNavStatus,
  type ThreadPreviewState,
  useThreadPreviewState,
} from "~/previewStateStore";
import {
  selectThreadRightPanelState,
  type ThreadRightPanelState,
  useRightPanelStore,
} from "~/rightPanelStore";
import { previewEnvironment } from "../../state/preview";
import { useAtomCommand } from "../../state/use-atom-command";
import { readSavedPanel, type SavedPanel, savedPanelOf } from "./panelPages.logic";

const STORAGE_KEY = windowKey("t3code:panel-pages:v1");
/** A drag of a divider changes the split many times a second. */
const SAVE_DELAY_MS = 400;
/** Threads whose pages are opening again, whose panel is not to be saved half done. */
const restoring = new Set<string>();

function readAll(): Record<string, unknown> {
  try {
    const all: unknown = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "{}");
    return typeof all === "object" && all !== null ? { ...all } : {};
  } catch {
    return {};
  }
}
function save(threadKey: string, panel: SavedPanel | null) {
  const { [threadKey]: before, ...others } = readAll();
  if (panel === null ? before === undefined : JSON.stringify(before) === JSON.stringify(panel))
    return;
  try {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify(panel === null ? others : { ...others, [threadKey]: panel }),
    );
  } catch {
    // Full or blocked storage only costs the pages after a restart.
  }
}

const pageOf = (preview: ThreadPreviewState) => (tabId: string) => {
  const session = preview.sessions[tabId];
  if (!session) return null;
  const status = previewNavStatus(session, preview.desktopByTabId[tabId] ?? null);
  if (status._tag === "Idle") return null;
  const { url } = status;
  return session.profileId ? { url, profileId: session.profileId } : { url };
};

/**
 * Brings the web pages of a divided panel back after the app restarts. The server keeps browser
 * tabs only while it runs, and without them the panel would lose the split as well.
 */
export function PanelPageKeeper({ threadRef }: { readonly threadRef: ScopedThreadRef }) {
  const threadKey = scopedThreadKey(threadRef);
  const preview = useThreadPreviewState(threadRef);
  const panel = useRightPanelStore((state) =>
    selectThreadRightPanelState(state.byThreadKey, threadRef),
  );
  const openPreview = useAtomCommand(previewEnvironment.open, { reportFailure: false });

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- saves the panel to storage, and once per server run opens the pages that run does not know
  useEffect(() => {
    const { listLoaded, serverEpoch } = preview;
    if (!listLoaded || serverEpoch === null || restoring.has(threadKey)) return;
    const saved = readSavedPanel(readAll()[threadKey]);
    if (saved && saved.epoch !== serverEpoch) {
      restoring.add(threadKey);
      save(threadKey, { ...saved, epoch: serverEpoch });
      void restore(threadRef, panel, saved, openPreview).finally(() => restoring.delete(threadKey));
      return;
    }
    const timer = window.setTimeout(
      () => save(threadKey, savedPanelOf(serverEpoch, panel, pageOf(preview))),
      SAVE_DELAY_MS,
    );
    return () => window.clearTimeout(timer);
  }, [openPreview, panel, preview, threadKey, threadRef]);
  return null;
}

async function restore(
  threadRef: ScopedThreadRef,
  panel: ThreadRightPanelState,
  saved: SavedPanel,
  openPreview: Parameters<typeof openUrlInPreview>[0]["openPreview"],
) {
  const slots: Record<string, string> = { ...saved.split.slots };
  for (const [slot, { url, profileId }] of Object.entries(saved.pages)) {
    if (panel.surfaces.some(({ id }) => id === slots[slot])) continue;
    await openUrlInPreview({
      threadRef,
      url,
      openPreview,
      background: true,
      onOpened: (tabId) => {
        slots[slot] = `browser:${tabId}`;
      },
      ...(profileId ? { profileId } : {}),
    });
  }
  restoring.delete(scopedThreadKey(threadRef));
  useRightPanelStore
    .getState()
    .restoreSplit(threadRef, { ...saved.split, slots }, slots[saved.activeSlot] ?? null);
}
