/* oxlint-disable t3code/no-untranslated-copy -- This page belongs to a personal fork and is Vietnamese by design. */
import { useLocation, useNavigate } from "@tanstack/react-router";

import { cn } from "~/lib/utils";
import { fitRow } from "../captains/fitRow.logic";
import { MoreButton } from "../captains/MoreButton";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import { useSidebar } from "../ui/sidebar";
import { AppIcon } from "./ViewIcon";
import { APP_IDS, type AppId, APPS, focusedOf } from "./workspace.logic";
import { openApp, useWorkspace } from "./workspaceStore";

const { row: ROW, more: MORE } = fitRow(APP_IDS);

/** The apps under the sidebar's tabs. Each opens as a panel of the workspace. */
export function AppShortcuts() {
  const navigate = useNavigate();
  const { isMobile, setOpenMobile } = useSidebar();
  const isOnWorkspace = useLocation({
    select: ({ pathname }) => /^\/workspace\/?$/.test(pathname),
  });
  const used = useWorkspace((state) => {
    const id = focusedOf(state);
    const view = id === null ? undefined : state.views[id];
    return view?.kind === "app" ? view.app : null;
  });
  const isOpenApp = (app: AppId) => isOnWorkspace && used === app;
  const show = (app: AppId) => {
    if (isMobile) setOpenMobile(false);
    openApp(app);
    void navigate({ to: "/workspace" });
  };
  return (
    <nav aria-label="App" className="flex gap-0.5">
      {ROW.map((app) => {
        const isOpen = isOpenApp(app);
        return (
          <SharedTooltipTrigger
            key={app}
            side="bottom"
            label={`Mở ${APPS[app].name} trong Workspace`}
            render={
              <button
                type="button"
                aria-label={APPS[app].name}
                aria-current={isOpen ? "page" : undefined}
                onClick={() => show(app)}
                className={cn(
                  "flex h-8 min-w-0 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-transparent px-1.5 text-sidebar-muted-foreground text-xs outline-none hover:bg-sidebar-row-hover hover:text-sidebar-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
                  isOpen && "border-primary/40 bg-primary/12 text-sidebar-foreground",
                )}
              >
                <AppIcon app={app} />
                <span className="hidden min-w-0 truncate @min-[30rem]:inline">
                  {APPS[app].name}
                </span>
              </button>
            }
          />
        );
      })}
      <MoreButton
        label="App khác"
        items={MORE.map((app) => ({
          key: app,
          label: APPS[app].name,
          icon: <AppIcon app={app} />,
          isOpen: isOpenApp(app),
          onOpen: () => show(app),
        }))}
      />
    </nav>
  );
}
