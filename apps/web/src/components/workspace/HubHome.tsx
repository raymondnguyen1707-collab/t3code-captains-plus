/* oxlint-disable t3code/no-untranslated-copy -- This page belongs to a personal fork and is Vietnamese by design. */
import { XIcon } from "lucide-react";

import { Kbd } from "../ui/kbd";
import { sectionsOf } from "./appHub.logic";
import { HubMark } from "./appHubMark";
import { type ListedHubApp, showHubApp, useAppHub, useHubPins } from "./appHubStore";
import { GroupedAppIcon } from "./AppShortcuts";

const CARD =
  "cursor-pointer rounded-xl border bg-foreground/3 text-left outline-none hover:border-primary/50 hover:bg-foreground/6 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset";

function Heading({ children }: { readonly children: string }) {
  return (
    <h3 className="flex items-center gap-2 font-semibold text-3xs text-muted-foreground uppercase tracking-wider after:flex-1 after:border-t">
      {children}
    </h3>
  );
}

/** What is running, every app, and the pages the user pinned. */
export function HubHome({ apps }: { readonly apps: ReadonlyArray<ListedHubApp> }) {
  const pages = useAppHub((state) => state.pages);
  const shots = useAppHub((state) => state.shots);
  const { pins, togglePin } = useHubPins();
  const sections = sectionsOf(apps);
  const ordered = sections.flatMap((section) => section.apps);
  const running = ordered.filter((app) => pages.some((page) => page.key === app.key));
  const pinned = pins.flatMap((pin) => {
    const app = apps.find(({ key }) => key === pin.appKey);
    return app ? [{ pin, app }] : [];
  });
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-4">
      <div className="flex items-center gap-3">
        <HubMark className="size-11 shrink-0" />
        <div className="min-w-0">
          <h2 className="font-semibold text-lg leading-tight">Chào anh</h2>
          <p className="text-muted-foreground text-xs">
            {running.length > 0
              ? `${running.length} app đang chạy, bấm vào là tiếp tục đúng chỗ đang làm.`
              : "Chọn một app để bắt đầu."}
          </p>
        </div>
      </div>
      {running.length > 0 ? (
        <>
          <Heading>Đang chạy</Heading>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(11rem,1fr))] gap-2">
            {running.map((app) => (
              <button
                key={app.key}
                type="button"
                className={`${CARD} overflow-hidden`}
                onClick={() => showHubApp(app)}
              >
                <span className="flex aspect-video items-center justify-center overflow-hidden bg-foreground/5">
                  {shots[app.key] ? (
                    <img
                      alt=""
                      src={shots[app.key]}
                      className="size-full object-cover object-top"
                    />
                  ) : (
                    <GroupedAppIcon app={app.entry} className="size-9 opacity-60" />
                  )}
                </span>
                <span className="flex items-center gap-2 px-2 py-1.5">
                  <GroupedAppIcon app={app.entry} />
                  <span className="min-w-0 flex-1 truncate font-medium text-xs">{app.name}</span>
                  <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-success" />
                </span>
              </button>
            ))}
          </div>
        </>
      ) : null}
      {sections.map(({ section, apps: inSection }) => (
        <section key={section.name} className="flex flex-col gap-2">
          <Heading>{section.name}</Heading>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(8.5rem,1fr))] gap-2">
            {inSection.map((app) => {
              const number = ordered.indexOf(app) + 1;
              return (
                <button
                  key={app.key}
                  type="button"
                  className={`${CARD} flex min-w-0 flex-col gap-1.5 p-2.5`}
                  onClick={() => showHubApp(app)}
                >
                  <span className="flex items-start justify-between">
                    <GroupedAppIcon app={app.entry} className="size-9 rounded-lg" />
                    {number <= 9 ? <Kbd>⌘{number}</Kbd> : null}
                  </span>
                  <span className="truncate font-medium text-xs">{app.name}</span>
                  {app.description ? (
                    <span className="line-clamp-2 text-3xs text-muted-foreground">
                      {app.description}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
        </section>
      ))}
      {pinned.length > 0 ? (
        <>
          <Heading>Trang đã ghim</Heading>
          <div className="flex flex-wrap gap-2">
            {pinned.map(({ pin, app }) => (
              <span
                key={`${pin.appKey} ${pin.url}`}
                className="flex max-w-full items-center rounded-full border bg-foreground/3 hover:border-primary/50"
              >
                <button
                  type="button"
                  className="flex min-w-0 cursor-pointer items-center gap-1.5 rounded-full py-1 pr-1 pl-2 text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
                  onClick={() => showHubApp(app, pin.url)}
                >
                  <GroupedAppIcon app={app.entry} className="size-4" />
                  <span className="max-w-56 truncate">{pin.title}</span>
                </button>
                <button
                  type="button"
                  aria-label={`Bỏ ghim ${pin.title}`}
                  className="mr-1 cursor-pointer rounded-full p-0.5 text-muted-foreground outline-none hover:bg-foreground/10 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
                  onClick={() => togglePin(pin)}
                >
                  <XIcon className="size-3" />
                </button>
              </span>
            ))}
          </div>
        </>
      ) : null}
    </div>
  );
}
