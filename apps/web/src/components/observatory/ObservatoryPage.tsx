/* oxlint-disable t3code/no-untranslated-copy -- This page belongs to a personal fork and is Vietnamese by design. */
import { parseScopedThreadKey } from "@t3tools/client-runtime/environment";
import { useNavigate } from "@tanstack/react-router";
import * as Schema from "effect/Schema";
import { LayoutGridIcon, ListChecksIcon, NetworkIcon, PanelRightOpenIcon } from "lucide-react";
import { useEffect, useEffectEvent, useState } from "react";

import { isElectron } from "~/env";
import { useLocalStorage } from "../../hooks/useLocalStorage";
import { cn } from "~/lib/utils";
import { workspaceAreaProps } from "../../lib/workspaceFocus";
import { buildThreadRouteParams } from "../../threadRoutes";
import { PageEmptyState } from "../PageEmptyState";
import { useSidebarOptions } from "../captains/sidebarOptions";
import { Button } from "../ui/button";
import { SidebarInset } from "../ui/sidebar";
import { Toggle } from "../ui/toggle";
import { ToggleGroup, ToggleGroupItem } from "../ui/toggle-group";
import { WorkspacePageHeader } from "../WorkspacePageHeader";
import { ActivityFeed, AgentDetail } from "./ActivityPanel";
import { AgentGraphCanvas, TONE_ICON, TONE_TEXT } from "./AgentGraphCanvas";
import { type AgentTone, isActive, TONE_LABEL, TONES } from "./observatory.logic";
import { isOverlayOpen, tiersOf } from "./monitor.logic";
import { MonitorView } from "./MonitorView";
import { useObservatory } from "./useObservatory";

const View = Schema.Struct({
  layout: Schema.Literals(["monitor", "team", "tree"]),
  isFeedOpen: Schema.Boolean,
});
const DEFAULT_VIEW: typeof View.Type = { layout: "monitor", isFeedOpen: true };

export function ObservatoryPage() {
  const navigate = useNavigate();
  const [view, setView] = useLocalStorage("t3code:observatory-view:v2", DEFAULT_VIEW, View);
  const isMonitor = view.layout === "monitor";
  const isTeam = view.layout === "team";
  const { options } = useSidebarOptions();
  const [tones, setTones] = useState<ReadonlySet<AgentTone> | null>(null);
  const [asked, setAsked] = useState<string | null>(null);
  const { graph, agents, events, feed, exchanges, nameOf } = useObservatory(tones, !isTeam, asked);
  const node = asked === null ? null : (agents.get(asked) ?? null);
  const selected = node?.key ?? null;
  const counts = new Map<AgentTone, number>();
  for (const { status } of agents.values())
    counts.set(status.tone, (counts.get(status.tone) ?? 0) + 1);
  const toggleTone = (tone: AgentTone, isOn: boolean) => {
    const next = new Set(tones);
    if (isOn) next.add(tone);
    else next.delete(tone);
    setTones(next.size > 0 ? next : null);
  };
  const onEscape = useEffectEvent((event: KeyboardEvent) => {
    if (event.key !== "Escape" || event.defaultPrevented || asked === null) return;
    // An open menu or dialog takes the key for itself.
    if (isOverlayOpen()) return;
    setAsked(null);
  });
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Escape must work wherever the focus is, so it listens on the window.
  useEffect(() => {
    window.addEventListener("keydown", onEscape);
    return () => window.removeEventListener("keydown", onEscape);
  }, []);
  const parent = graph.edges.find((edge) => edge.to === selected)?.from;

  const open = (key: string) => {
    const ref = parseScopedThreadKey(key);
    if (ref)
      void navigate({ to: "/$environmentId/$threadId", params: buildThreadRouteParams(ref) });
  };

  return (
    <SidebarInset
      {...workspaceAreaProps("observatory", 1)}
      className="h-dvh min-h-0 overflow-hidden overscroll-y-none"
    >
      <div className="flex min-h-0 min-w-0 flex-1 flex-col bg-background">
        <WorkspacePageHeader electron={isElectron} className="border-b">
          <h1 className="shrink-0 font-medium text-sm">Observatory</h1>
          <p className="shrink-0 text-muted-foreground text-xs tabular-nums max-sm:hidden">
            {agents.size} agent
          </p>
          <div
            role="group"
            aria-label="Lọc theo trạng thái"
            className="flex min-w-0 flex-1 items-center gap-0.5 overflow-x-auto [scrollbar-width:none]"
          >
            {(isMonitor ? [] : TONES).map((tone) => {
              const Glyph = TONE_ICON[tone];
              const count = counts.get(tone) ?? 0;
              return (
                <Toggle
                  key={tone}
                  size="xs"
                  data-tone-filter={tone}
                  aria-label={`${TONE_LABEL[tone]}: ${count}`}
                  pressed={tones?.has(tone) ?? false}
                  onPressedChange={(isOn) => toggleTone(tone, isOn)}
                >
                  <Glyph className={cn("size-3", TONE_TEXT[tone], count === 0 && "opacity-50")} />
                  <span className={cn("text-xs", count === 0 && "text-muted-foreground")}>
                    <span className="max-xl:hidden">{TONE_LABEL[tone]} </span>
                    <span className="tabular-nums">{count}</span>
                  </span>
                </Toggle>
              );
            })}
          </div>
          <ToggleGroup
            aria-label="Bố cục"
            value={[view.layout]}
            onValueChange={([next]) =>
              next &&
              setView({ ...view, layout: next === "tree" || next === "team" ? next : "monitor" })
            }
          >
            <ToggleGroupItem value="monitor">
              <ListChecksIcon />
              Theo dõi
            </ToggleGroupItem>
            <ToggleGroupItem value="team">
              <LayoutGridIcon />
              Đội
            </ToggleGroupItem>
            <ToggleGroupItem value="tree">
              <NetworkIcon />
              Sơ đồ
            </ToggleGroupItem>
          </ToggleGroup>
          {isMonitor || view.isFeedOpen ? null : (
            <Button
              size="icon-xs"
              variant="ghost"
              aria-label="Mở hoạt động trực tiếp"
              onClick={() => setView({ ...view, isFeedOpen: true })}
            >
              <PanelRightOpenIcon />
            </Button>
          )}
        </WorkspacePageHeader>
        <div className="flex min-h-0 flex-1 max-lg:flex-col">
          {isMonitor && agents.size > 0 ? (
            <MonitorView
              tiers={tiersOf(agents.values())}
              doingOf={(key) => events.get(key)?.activities.at(-1)?.text ?? null}
              replyOf={(key) =>
                events.get(key)?.activities.findLast(({ kind }) => kind === "reply")?.detail ?? null
              }
              onOpen={open}
            />
          ) : graph.nodes.length === 0 ? (
            <div className="flex min-h-0 flex-1 items-center justify-center p-6">
              <PageEmptyState
                icon={<NetworkIcon />}
                title={tones ? "Không có agent nào ở trạng thái này" : "Chưa có agent nào"}
                description={
                  tones
                    ? "Bỏ chọn trạng thái ở đầu trang để xem cả đội."
                    : "Tạo captain hoặc mở một thread, sơ đồ sẽ hiện ở đây."
                }
              />
            </div>
          ) : (
            <AgentGraphCanvas
              // Each layout keeps its own view.
              key={view.layout}
              isTeam={isTeam}
              motion={options.motion}
              graph={graph}
              exchanges={exchanges}
              doingOf={(key) => events.get(key)?.activities.at(-1)?.text ?? null}
              latestAgent={
                feed.find(({ agent }) => {
                  const by = agents.get(agent);
                  return by !== undefined && isActive(by.status);
                })?.agent ?? null
              }
              selected={selected}
              onSelect={setAsked}
              onOpen={open}
            />
          )}
          {!isMonitor && (node || view.isFeedOpen) ? (
            <aside
              aria-label={node ? `Chi tiết ${node.name}` : "Hoạt động trực tiếp"}
              className="flex min-h-0 shrink-0 flex-col border-l bg-background lg:w-90 max-lg:h-2/5 max-lg:border-t max-lg:border-l-0"
            >
              {node ? (
                <AgentDetail
                  key={node.key}
                  node={node}
                  activities={events.get(node.key)?.activities ?? []}
                  task={events.get(node.key)?.task ?? null}
                  exchanges={exchanges.filter(
                    (one) => one.from === node.key || one.to === node.key,
                  )}
                  parentName={parent ? nameOf(parent) : null}
                  nameOf={nameOf}
                  canSelect={(key) => agents.has(key)}
                  onSelect={setAsked}
                  onOpen={() => open(node.key)}
                  onClose={() => setAsked(null)}
                />
              ) : (
                <ActivityFeed
                  feed={feed}
                  nameOf={nameOf}
                  onSelect={setAsked}
                  onCollapse={() => setView({ ...view, isFeedOpen: false })}
                />
              )}
            </aside>
          ) : null}
        </div>
      </div>
    </SidebarInset>
  );
}
