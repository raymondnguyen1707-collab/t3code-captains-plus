/* oxlint-disable t3code/no-untranslated-copy -- This page belongs to a personal fork and is Vietnamese by design. */
import { isElectron } from "~/env";
import { workspaceAreaProps } from "../../lib/workspaceFocus";
import { SidebarInset } from "../ui/sidebar";
import { WorkspacePageHeader } from "../WorkspacePageHeader";
import { NewsView } from "./NewsView";

export function NewsPage() {
  return (
    <SidebarInset
      {...workspaceAreaProps("news", 1)}
      className="h-dvh min-h-0 overflow-hidden overscroll-y-none"
    >
      <WorkspacePageHeader electron={isElectron} className="border-b">
        <h1 className="shrink-0 font-medium text-sm">Tin tức</h1>
        <p className="min-w-0 truncate text-muted-foreground text-xs">
          Muốn đọc cạnh thread: mở thread, bấm + ở panel bên phải, chọn News.
        </p>
      </WorkspacePageHeader>
      <NewsView />
    </SidebarInset>
  );
}
