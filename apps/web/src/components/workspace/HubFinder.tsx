/* oxlint-disable t3code/no-untranslated-copy -- This page belongs to a personal fork and is Vietnamese by design. */
import { BotIcon, Columns2Icon, HouseIcon, PowerIcon } from "lucide-react";
import { useState } from "react";

import { Command, CommandInput, CommandItem, CommandList } from "../ui/command";
import { hubPanelId, matchesQuery } from "./appHub.logic";
import {
  hideAppHub,
  type ListedHubApp,
  setHubFinding,
  showHubApp,
  showHubHome,
  splitHubApp,
  unloadAllHubApps,
  useAppHub,
  useHubPins,
} from "./appHubStore";
import { GroupedAppIcon } from "./AppShortcuts";
import { useAgentHandOver } from "./useAgentHandOver";
import { urlToKeep } from "./workspace.logic";
import { useTabs } from "./workspaceStore";

/** Finds an app, a pinned page or something to do, over the popup. */
export function HubFinder({ apps }: { readonly apps: ReadonlyArray<ListedHubApp> }) {
  const [query, setQuery] = useState("");
  const shown = useAppHub((state) => apps.find((app) => app.key === state.shown));
  const hasPages = useAppHub((state) => state.pages.length > 0);
  const { pins } = useHubPins();
  const { toNewThread } = useAgentHandOver();

  const found = apps.filter((app) => matchesQuery(query, app.name, app.description));
  const items = [
    ...found.map((app) => ({
      id: `open ${app.key}`,
      icon: <GroupedAppIcon app={app.entry} />,
      label: `Mở ${app.name}`,
      note: app.section?.name,
      run: () => showHubApp(app),
    })),
    // Only once something is typed: the list would double otherwise.
    ...(shown && query.trim() !== "" ? found.filter((app) => app.key !== shown.key) : []).map(
      (app) => ({
        id: `beside ${app.key}`,
        icon: <Columns2Icon />,
        label: `Mở ${app.name} bên cạnh ${shown!.name}`,
        note: undefined,
        run: () => splitHubApp(app),
      }),
    ),
    ...pins.flatMap((pin) => {
      const app = apps.find(({ key }) => key === pin.appKey);
      if (!app || !matchesQuery(query, pin.title, app.name)) return [];
      return [
        {
          id: `pin ${pin.appKey} ${pin.url}`,
          icon: <GroupedAppIcon app={app.entry} />,
          label: pin.title,
          note: `Đã ghim · ${app.name}`,
          run: () => showHubApp(app, pin.url),
        },
      ];
    }),
    ...[
      shown && toNewThread
        ? {
            id: "agent",
            icon: <BotIcon />,
            label: "Gửi trang đang xem cho thread mới",
            note: undefined,
            run: () => {
              const nav = useTabs.getState()[hubPanelId(shown.key)]?.navStatus;
              const loaded = nav && nav.kind !== "Idle" ? nav : null;
              hideAppHub();
              void toNewThread({
                title: loaded?.title || shown.name,
                url: (loaded && urlToKeep(loaded.url)) ?? shown.url,
              });
            },
          }
        : null,
      shown ? { id: "home", icon: <HouseIcon />, label: "Về trang chủ", run: showHubHome } : null,
      hasPages
        ? { id: "off", icon: <PowerIcon />, label: "Tắt hết trang", run: unloadAllHubApps }
        : null,
    ].flatMap((item) =>
      item && matchesQuery(query, item.label) ? [{ note: undefined, ...item }] : [],
    ),
  ];

  return (
    <div
      className="absolute inset-0 z-10 flex items-start justify-center bg-background/60 px-4 pt-14"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) setHubFinding(false);
      }}
    >
      <div className="flex max-h-[70%] w-full max-w-md flex-col overflow-hidden rounded-xl border bg-popover text-popover-foreground shadow-2xl">
        <Command mode="none" value={query} onValueChange={setQuery} aria-label="Tìm trong PATI Hub">
          <CommandInput placeholder="Tìm app, trang đã ghim, việc làm..." />
          <CommandList className="min-h-0 overflow-y-auto">
            {items.length === 0 ? (
              <div role="status" className="px-3 py-6 text-center text-muted-foreground text-sm">
                Không thấy gì khớp.
              </div>
            ) : (
              items.map((item) => (
                <CommandItem key={item.id} value={item.id} onClick={item.run}>
                  <span className="flex w-full min-w-0 items-center gap-2">
                    <span className="flex size-4 shrink-0 items-center justify-center [&_svg]:size-4">
                      {item.icon}
                    </span>
                    <span className="min-w-0 flex-1 truncate">{item.label}</span>
                    {item.note ? (
                      <span className="shrink-0 text-3xs text-muted-foreground">{item.note}</span>
                    ) : null}
                  </span>
                </CommandItem>
              ))
            )}
          </CommandList>
        </Command>
      </div>
    </div>
  );
}
