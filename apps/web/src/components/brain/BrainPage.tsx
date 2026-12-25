/* oxlint-disable t3code/no-untranslated-copy -- This page belongs to a personal fork and is Vietnamese by design. */
import { BrainIcon } from "lucide-react";
import { useEffect, useRef } from "react";

import { isElectron } from "~/env";
import { cn } from "~/lib/utils";
import { workspaceAreaProps } from "../../lib/workspaceFocus";
import { callAssistant } from "../assistant/assistantStore";
import { useMyDay } from "../myday/mydayStore";
import { PageEmptyState } from "../PageEmptyState";
import { SidebarInset } from "../ui/sidebar";
import { WorkspacePageHeader } from "../WorkspacePageHeader";
import { BrainCanvas } from "./BrainCanvas";
import { BrainFinder } from "./BrainFinder";
import { flushNote, refreshBrain, useBrain } from "./brainStore";
import { NotePanel } from "./NotePanel";

const REFRESH_MS = 10_000;

/** The vault as a brain: find, read, edit and talk about notes in one place. */
export function BrainPage() {
  const brain = useBrain((state) => state.brain);
  const isOffline = useBrain((state) => state.isOffline);
  const isReading = useBrain((state) => state.selected !== null);
  const assistant = useMyDay((state) => state.assistant);
  const searchField = useRef<HTMLInputElement>(null);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- the vault changes on disk and has no way to push
  useEffect(() => {
    void refreshBrain();
    const timer = window.setInterval(() => void refreshBrain(), REFRESH_MS);
    return () => {
      window.clearInterval(timer);
      void flushNote();
    };
  }, []);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- "/" jumps to the search from anywhere on this page
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const isTyping = (event.target as Element | null)?.closest(
        "input, textarea, [contenteditable]",
      );
      if (event.key !== "/" || isTyping || event.metaKey || event.ctrlKey) return;
      event.preventDefault();
      searchField.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <SidebarInset
      {...workspaceAreaProps("brain", 1)}
      className="h-dvh min-h-0 overflow-hidden overscroll-y-none"
    >
      <WorkspacePageHeader electron={isElectron} className="border-b">
        <h1 className="shrink-0 font-medium text-sm">Brain</h1>
        <p className="min-w-0 flex-1 truncate text-muted-foreground text-xs tabular-nums">
          {brain
            ? `${brain.notes.length.toLocaleString("vi-VN")} note, ${(brain.links.length / 2).toLocaleString("vi-VN")} liên kết${isOffline ? ". Mất kết nối T3 Companion, đang hiện bản đã đọc." : ""}`
            : null}
        </p>
      </WorkspacePageHeader>
      {brain ? (
        <div className="relative flex min-h-0 flex-1">
          <BrainFinder searchRef={searchField} />
          <div className={cn("relative flex min-w-0 flex-1", isReading && "max-md:hidden")}>
            <BrainCanvas onCore={() => assistant && callAssistant()} />
          </div>
          <NotePanel brain={brain} />
        </div>
      ) : (
        <PageEmptyState
          icon={<BrainIcon />}
          title={isOffline ? "T3 Companion chưa chạy" : "Đang đọc Brain…"}
          description={
            isOffline
              ? "Chương trình này đọc và ghi các file trong vault trên máy Mac của anh."
              : "Lần đầu mất khoảng một giây."
          }
        />
      )}
    </SidebarInset>
  );
}
