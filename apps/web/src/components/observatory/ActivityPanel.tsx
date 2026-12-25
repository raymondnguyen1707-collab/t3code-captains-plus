/* oxlint-disable t3code/no-untranslated-copy -- This page belongs to a personal fork and is Vietnamese by design. */
import {
  ArrowDownLeftIcon,
  ArrowUpRightIcon,
  BotIcon,
  BrainIcon,
  CircleAlertIcon,
  FileTextIcon,
  GlobeIcon,
  HandHelpingIcon,
  InfoIcon,
  ListChecksIcon,
  type LucideIcon,
  MessageCircleIcon,
  MessagesSquareIcon,
  PanelRightCloseIcon,
  SearchIcon,
  TerminalIcon,
  WrenchIcon,
  XIcon,
} from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "~/lib/utils";
import { PixelAvatar } from "../captains/PixelAvatar";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { ScrollArea } from "../ui/scroll-area";
import type { Activity, ActivityKind, CurrentTask, Exchange } from "./activity.logic";
import { StatusText } from "./AgentGraphCanvas";
import { ModelName } from "./ModelName";
import { type AgentNode, groupLabelOf, KIND_LABEL, TONE_LABEL } from "./observatory.logic";

const ICONS: Record<ActivityKind, LucideIcon> = {
  command: TerminalIcon,
  file: FileTextIcon,
  search: SearchIcon,
  web: GlobeIcon,
  message: MessagesSquareIcon,
  delegate: BotIcon,
  reply: MessageCircleIcon,
  thinking: BrainIcon,
  tool: WrenchIcon,
  plan: ListChecksIcon,
  ask: HandHelpingIcon,
  error: CircleAlertIcon,
  system: InfoIcon,
};

const clock = new Intl.DateTimeFormat("vi-VN", { hour: "2-digit", minute: "2-digit" });
const dayAndClock = new Intl.DateTimeFormat("vi-VN", {
  day: "2-digit",
  month: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
});
const DAY_MS = 24 * 60 * 60 * 1000;
const timeLabel = (at: number) => (Date.now() - at < DAY_MS ? clock : dayAndClock).format(at);

function StateBadge({ state }: { state: Activity["state"] }) {
  if (state === "running")
    return (
      <Badge size="sm" variant="success">
        Đang chạy
      </Badge>
    );
  if (state === "failed")
    return (
      <Badge size="sm" variant="error">
        Lỗi
      </Badge>
    );
  return state === "stopped" ? (
    <Badge size="sm" variant="secondary">
      Đã dừng
    </Badge>
  ) : null;
}

function ActivityRow(props: {
  readonly activity: Activity;
  readonly agentName?: string | null;
  readonly onSelect?: () => void;
}) {
  const { activity } = props;
  const Icon = ICONS[activity.kind];
  return (
    <li className="flex min-w-0 gap-2.5 px-3 py-2" data-activity={activity.kind}>
      <Icon
        aria-hidden
        className={cn(
          "mt-0.5 size-3.5 shrink-0 text-muted-foreground",
          activity.state === "running" && "text-success",
          activity.state === "failed" && "text-destructive",
        )}
      />
      <div className="min-w-0 flex-1 text-xs">
        {props.onSelect ? (
          <button
            type="button"
            onClick={props.onSelect}
            className="block max-w-full cursor-pointer truncate rounded-sm font-medium text-foreground outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
          >
            {props.agentName ?? "Agent"}
          </button>
        ) : null}
        <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 text-foreground/85">
          <span className="min-w-0 break-words" dir="auto">
            {activity.text}
          </span>
          {activity.count > 1 ? (
            <span className="text-muted-foreground tabular-nums">×{activity.count}</span>
          ) : null}
          <StateBadge state={activity.state} />
        </div>
        {activity.detail ? (
          <div
            className={cn(
              "mt-0.5 line-clamp-2 break-words text-muted-foreground",
              activity.kind === "command" && "font-mono text-2xs",
            )}
            dir="auto"
          >
            {activity.detail}
          </div>
        ) : null}
      </div>
      <time className="shrink-0 text-2xs text-muted-foreground tabular-nums">
        {timeLabel(activity.at)}
      </time>
    </li>
  );
}

const Empty = ({ children }: { children: ReactNode }) => (
  <p className="px-3 py-2 text-muted-foreground text-xs">{children}</p>
);

export function ActivityFeed(props: {
  readonly feed: ReadonlyArray<Activity>;
  readonly nameOf: (key: string) => string | null;
  readonly onSelect: (key: string) => void;
  readonly onCollapse: () => void;
}) {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex h-10 shrink-0 items-center justify-between gap-2 border-b pr-1.5 pl-3">
        <h2 className="font-medium text-sm">Hoạt động trực tiếp</h2>
        <span className="ml-auto text-muted-foreground text-xs tabular-nums">
          {props.feed.length} mục mới nhất
        </span>
        <Button
          size="icon-xs"
          variant="ghost"
          aria-label="Thu gọn hoạt động trực tiếp"
          onClick={props.onCollapse}
        >
          <PanelRightCloseIcon />
        </Button>
      </div>
      <ScrollArea className="min-h-0 flex-1">
        {props.feed.length === 0 ? (
          <Empty>Chưa có hoạt động nào. Dòng mới hiện ở đây khi agent bắt đầu làm việc.</Empty>
        ) : (
          <ul className="divide-y divide-border/60" data-observatory-feed>
            {props.feed.map((activity) => (
              <ActivityRow
                key={`${activity.agent}:${activity.id}`}
                activity={activity}
                agentName={props.nameOf(activity.agent)}
                onSelect={() => props.onSelect(activity.agent)}
              />
            ))}
          </ul>
        )}
      </ScrollArea>
    </div>
  );
}

function Section({
  title,
  count,
  children,
}: {
  title: string;
  count?: number;
  children: ReactNode;
}) {
  return (
    <section className="border-t py-2">
      <h3 className="flex items-baseline justify-between px-3 py-1 font-medium text-muted-foreground text-xs">
        {title}
        {count ? <span className="tabular-nums">{count}</span> : null}
      </h3>
      {children}
    </section>
  );
}

const MAX_EXCHANGES = 25;

export function AgentDetail(props: {
  readonly node: AgentNode;
  readonly activities: ReadonlyArray<Activity>;
  readonly task: CurrentTask | null;
  /** Newest first, only the ones this agent is in. */
  readonly exchanges: ReadonlyArray<Exchange>;
  readonly parentName: string | null;
  readonly nameOf: (key: string) => string | null;
  readonly canSelect: (key: string) => boolean;
  readonly onSelect: (key: string) => void;
  readonly onOpen: () => void;
  readonly onClose: () => void;
}) {
  const { node, task, exchanges } = props;
  const newest = props.activities.at(-1);
  const isLoading = props.activities.length === 0 && node.thread.visibleItemCount > 0;
  const group = groupLabelOf(node.thread);
  const facts = [
    KIND_LABEL[node.kind],
    props.parentName ? `dưới ${props.parentName}` : group && node.kind === "worker" ? group : null,
  ].filter(Boolean);
  return (
    <div className="flex min-h-0 flex-1 flex-col" data-observatory-detail={node.key}>
      <div className="flex shrink-0 items-start gap-3 p-3">
        <PixelAvatar look={node.look} className="size-9" />
        <div className="min-w-0 flex-1">
          <h2 className="break-words font-medium text-sm" dir="auto">
            {node.name}
          </h2>
          {node.role ? (
            <p className="text-muted-foreground text-xs" dir="auto">
              {node.role}
            </p>
          ) : null}
          <p className="mt-0.5 break-words text-muted-foreground text-xs">{facts.join(" · ")}</p>
          <ModelName slug={node.thread.modelSelection.model} className="mt-0.5" hasRoute />
        </div>
        <Button size="icon-xs" variant="ghost" aria-label="Đóng chi tiết" onClick={props.onClose}>
          <XIcon />
        </Button>
      </div>
      <div className="flex shrink-0 items-center justify-between px-3 pb-3 text-xs">
        <span className="flex min-w-0 items-center gap-1.5">
          <StatusText status={node.status} />
          {node.status.label !== TONE_LABEL[node.status.tone] ? (
            <span className="truncate text-muted-foreground">{node.status.label}</span>
          ) : null}
        </span>
        <Button size="xs" variant="outline" onClick={props.onOpen}>
          Mở thread
        </Button>
      </div>
      <ScrollArea className="min-h-0 flex-1">
        <Section title="Việc hiện tại">
          <div className="space-y-1.5 px-3 text-xs">
            <p className="line-clamp-6 break-words text-foreground/85" dir="auto">
              {task?.text ?? (isLoading ? "Đang tải…" : "Chưa được giao việc nào.")}
            </p>
            {task && task.total > 0 ? (
              <div className="flex items-center gap-2 text-muted-foreground">
                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-success"
                    style={{ width: `${(task.done / task.total) * 100}%` }}
                  />
                </div>
                <span className="tabular-nums">
                  {task.done}/{task.total} bước
                </span>
              </div>
            ) : null}
            {newest && node.status.tone === "working" ? (
              <p className="text-muted-foreground" dir="auto">
                Vừa làm: {newest.text}
              </p>
            ) : null}
            {node.status.tone === "failed" && node.thread.source.lastError ? (
              <p className="break-words text-destructive-foreground" dir="auto">
                {node.thread.source.lastError}
              </p>
            ) : null}
          </div>
        </Section>
        <Section title="Lịch sử liên lạc" count={exchanges.length}>
          {exchanges.length === 0 ? (
            <Empty>{isLoading ? "Đang tải…" : "Chưa trao đổi với agent nào."}</Empty>
          ) : (
            <ul>
              {exchanges.slice(0, MAX_EXCHANGES).map((one) => {
                const isSent = one.from === node.key;
                const other = isSent ? one.to : one.from;
                const Arrow = isSent ? ArrowUpRightIcon : ArrowDownLeftIcon;
                const verb = isSent
                  ? one.kind === "message"
                    ? "Nhắn cho"
                    : "Giao việc cho"
                  : one.kind === "message"
                    ? "Nhận tin từ"
                    : "Nhận việc từ";
                const name = props.nameOf(other) ?? "thread không còn trong danh sách";
                return (
                  <li key={one.id} className="flex gap-2.5 px-3 py-1.5 text-xs">
                    <Arrow
                      aria-hidden
                      className={cn(
                        "mt-0.5 size-3.5 shrink-0",
                        isSent ? "text-primary" : "text-info",
                      )}
                    />
                    <div className="min-w-0 flex-1">
                      <span className="text-muted-foreground">{verb} </span>
                      {props.canSelect(other) ? (
                        <button
                          type="button"
                          onClick={() => props.onSelect(other)}
                          className="cursor-pointer rounded-sm text-left font-medium outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
                        >
                          {name}
                        </button>
                      ) : (
                        <span className="font-medium">{name}</span>
                      )}
                      {one.text ? (
                        <p className="line-clamp-3 break-words text-foreground/80" dir="auto">
                          {one.text}
                        </p>
                      ) : null}
                    </div>
                    <time className="shrink-0 text-2xs text-muted-foreground tabular-nums">
                      {timeLabel(one.at)}
                    </time>
                  </li>
                );
              })}
            </ul>
          )}
        </Section>
        <Section title="Hoạt động gần đây">
          {props.activities.length === 0 ? (
            <Empty>{isLoading ? "Đang tải…" : "Chưa có hoạt động."}</Empty>
          ) : (
            <ul>
              {props.activities.toReversed().map((activity) => (
                <ActivityRow key={activity.id} activity={activity} />
              ))}
            </ul>
          )}
        </Section>
      </ScrollArea>
    </div>
  );
}
