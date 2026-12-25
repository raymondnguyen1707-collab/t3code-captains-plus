/* oxlint-disable t3code/no-untranslated-copy -- This page belongs to a personal fork and is Vietnamese by design. */
import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import type { ScopedThreadRef } from "@t3tools/contracts";
import { useEffect, useState } from "react";

import { useComposerDraftStore } from "../../composerDraftStore";
import { ComposerHandleContext } from "../../composerHandleContext";
import type { SideChatParentPanel } from "../../lib/sideChatPane";
import {
  selectSelectedRightPanelSurface,
  selectThreadRightPanelState,
  useRightPanelStore,
} from "../../rightPanelStore";
import { useQuietThreadShell } from "../../state/entities";
import { useEnvironmentShellHasSnapshot } from "../../state/shell";
import { useThreadPopout } from "../../threadPopoutStore";
import ChatView from "../ChatView";
import { BackgroundThreadContext } from "../chat/backgroundThread";
import { PoppedOutThreadState } from "../ThreadPopoutHost";
import { Button } from "../ui/button";
import type { View } from "./workspace.logic";
import { show } from "./workspaceStore";

type ChatPanelView = Extract<View, { readonly kind: "thread" | "draft" }>;

/** The chat of a panel, composer included. A new chat turns into its thread in place. */
export function WorkspaceChat(props: {
  readonly panelId: string;
  readonly view: ChatPanelView;
  readonly onOpenFull: (threadRef: ScopedThreadRef) => void;
}) {
  const { panelId, view } = props;
  const draftId = view.draftId ?? null;
  const draft = useComposerDraftStore((store) =>
    view.kind === "draft" ? store.getDraftSession(view.draftId) : null,
  );
  const sentAs = useComposerDraftStore((store) =>
    view.kind === "draft" ? store.getPromotedDraftRedirect(view.draftId) : null,
  );
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- the panel follows a new chat to the thread that its first message created
  useEffect(() => {
    if (view.kind === "draft" && draft === null && sentAs !== null)
      show(panelId, { kind: "thread", ...sentAs, draftId: view.draftId });
  }, [draft, panelId, sentAs, view]);

  const threadRef =
    view.kind === "thread"
      ? scopeThreadRef(view.environmentId, view.threadId)
      : draft
        ? scopeThreadRef(draft.environmentId, draft.threadId)
        : sentAs;
  const shell = useQuietThreadShell(threadRef);
  const isLoaded = useEnvironmentShellHasSnapshot(threadRef?.environmentId ?? null);
  const isPoppedOut = useThreadPopout(threadRef) !== undefined;

  if (threadRef === null) return <Notice>Bản nháp này không còn nữa.</Notice>;
  if (isPoppedOut) return <PoppedOutThreadState threadRef={threadRef} />;
  if (view.kind === "thread" && shell === null && draftId === null)
    return (
      <Notice>{isLoaded ? "Thread này không còn trong danh sách." : "Đang tải thread…"}</Notice>
    );

  const openFull = () => props.onOpenFull(threadRef);
  // The diff and the terminal belong to the full thread page, so both lead there.
  const parentPanel: SideChatParentPanel = {
    hostRef: threadRef,
    openToolDiff: openFull,
    runShellCommand: openFull,
  };
  const key = draftId ?? `${threadRef.environmentId}:${threadRef.threadId}`;
  return (
    // The attribute is how an embedded chat knows that the keyboard is meant for it.
    <div data-side-chat-pane className="flex min-h-0 flex-1 flex-col">
      <BackgroundThreadContext value>
        <ComposerHandleContext value={null}>
          {view.kind === "draft" && draft !== null ? (
            <ChatView
              key={key}
              {...threadRef}
              routeKind="draft"
              draftId={view.draftId}
              embedded={parentPanel}
            />
          ) : (
            <ChatView key={key} {...threadRef} routeKind="server" embedded={parentPanel} />
          )}
        </ComposerHandleContext>
      </BackgroundThreadContext>
      <SidePanelNotice key={`notice:${key}`} threadRef={threadRef} onOpenFull={openFull} />
    </div>
  );
}

function Notice({ children }: { readonly children: string }) {
  return (
    <p className="p-4 text-muted-foreground text-sm" role="status">
      {children}
    </p>
  );
}

/**
 * A file, a diff or a page opened from the chat lands in the side panel of the full thread page,
 * which is not on screen here. This says so.
 */
function SidePanelNotice(props: {
  readonly threadRef: ScopedThreadRef;
  readonly onOpenFull: () => void;
}) {
  const surfaceId = useRightPanelStore((state) =>
    selectThreadRightPanelState(state.byThreadKey, props.threadRef).isOpen
      ? (selectSelectedRightPanelSurface(state.byThreadKey, props.threadRef)?.id ?? null)
      : null,
  );
  const [seen, setSeen] = useState(surfaceId);
  if (surfaceId === null || surfaceId === seen) return null;
  return (
    <div
      role="status"
      className="flex shrink-0 items-center gap-1 border-t bg-muted/40 py-1 pr-1 pl-3 text-xs"
    >
      <span className="min-w-0 flex-1 truncate text-muted-foreground">
        Nội dung vừa mở nằm ở panel phải của thread.
      </span>
      <Button size="xs" variant="ghost" onClick={props.onOpenFull}>
        Xem
      </Button>
      <Button size="xs" variant="ghost-muted" onClick={() => setSeen(surfaceId)}>
        Bỏ qua
      </Button>
    </div>
  );
}
