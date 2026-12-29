/* oxlint-disable t3code/no-untranslated-copy -- This page belongs to a personal fork and is Vietnamese by design. */
import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import { useNavigate } from "@tanstack/react-router";
import * as Schema from "effect/Schema";
import {
  CalendarDaysIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CircleAlertIcon,
  CircleCheckIcon,
  CircleDashedIcon,
  ClockAlertIcon,
  type LucideIcon,
  WebhookIcon,
} from "lucide-react";
import { type CSSProperties, type ReactNode, useEffect, useRef, useState } from "react";

import { entriesOf, type Block, type Meeting } from "@t3tools/shared/dayPlan";

import { isElectron } from "~/env";
import { cn } from "~/lib/utils";
import { useLocalStorage } from "../../hooks/useLocalStorage";
import { useNowMinute } from "../../hooks/useNowMinute";
import { workspaceAreaProps } from "../../lib/workspaceFocus";
import { useQuietThreadShells } from "../../state/entities";
import { useConnectedEnvironmentIds } from "../../state/environments";
import { buildThreadRouteParams } from "../../threadRoutes";
import type { CaptainLook } from "../captains/captains.logic";
import { PixelAvatar } from "../captains/PixelAvatar";
import { dayStart, isLive, postsToThread, type Routine, useRoutines } from "../captains/routines";
import { useChosenLooks } from "../captains/sidebarOptions";
import { LOOK_COLORS } from "../captains/sprites";
import { lookFor, threadLook } from "../captains/threadBot.logic";
import { useCaptainActions } from "../captains/useCaptainActions";
import { readDay, readLark } from "../companion/companion";
import { PageEmptyState } from "../PageEmptyState";
import { Button } from "../ui/button";
import { Popover, PopoverPopup, PopoverTrigger } from "../ui/popover";
import { Tooltip, TooltipPopup, TooltipTrigger } from "../ui/tooltip";
import { SidebarInset } from "../ui/sidebar";
import { ToggleGroup, ToggleGroupItem } from "../ui/toggle-group";
import { WorkspacePageHeader } from "../WorkspacePageHeader";
import {
  type CalendarLayout,
  type CalendarRun,
  clock,
  groupByTask,
  groupRoutines,
  isFrequent,
  dayKey,
  placeRuns,
  placeSpans,
  rangeText,
  routineKey,
  runsBetween,
  type RunState,
  scheduleText,
  shownDays,
  step,
  untilText,
  weekdayText,
  whenText,
} from "./calendar.logic";

const HOUR_HEIGHT = 48;
const SPAN_CLASS: Partial<Record<Block["kind"] | "meeting", string>> = {
  focus: "border-primary bg-primary/15",
  break: "border-success bg-success/15",
  meeting: "border-destructive bg-destructive/20",
};
const HOURS = Array.from({ length: 24 }, (_, hour) => hour);
const OPENS_AT_HOUR = 7;
const MONTH_LINES = 3;

const Layout = Schema.Literals(["day", "week", "month"]);
const LAYOUTS = [
  { value: "day", label: "Ngày" },
  { value: "week", label: "Tuần" },
  { value: "month", label: "Tháng" },
] as const;

const STATES: Readonly<
  Record<
    RunState,
    { readonly label: string; readonly icon: LucideIcon | null; readonly className: string }
  >
> = {
  planned: { label: "Sắp chạy", icon: null, className: "" },
  late: { label: "Quá giờ, chưa chạy", icon: ClockAlertIcon, className: "text-warning-foreground" },
  running: { label: "Đang chạy", icon: CircleDashedIcon, className: "text-info-foreground" },
  done: { label: "Đã chạy", icon: CircleCheckIcon, className: "text-success-foreground" },
  failed: { label: "Lỗi", icon: CircleAlertIcon, className: "text-error-foreground" },
};

/** What a run looks like and does, worked out once for the list and the grid. */
interface TaskView {
  readonly look: CaptainLook;
  /** The thread it posts to. Null when each run starts its own, or when it is archived. */
  readonly thread: EnvironmentThreadShell | null;
}

function StateIcon(props: { state: RunState; className?: string }) {
  const { icon: Icon, label, className } = STATES[props.state];
  return Icon ? (
    <Icon
      role="img"
      aria-label={label}
      className={cn("size-3 shrink-0", className, props.className)}
    />
  ) : null;
}

function TaskDetails(props: {
  readonly routine: Routine;
  readonly view: TaskView;
  readonly now: number;
  readonly onOpenThread: (thread: EnvironmentThreadShell) => void;
  readonly onEdit: (routine: Routine) => void;
}) {
  const { routine, view, now } = props;
  const { task } = routine;
  const { runRoutine, toggleRoutine } = useCaptainActions();
  const [busy, setBusy] = useState(false);
  const act = async (work: Promise<boolean>) => {
    setBusy(true);
    await work;
    setBusy(false);
  };
  const fact = (label: string, value: ReactNode) => (
    <>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 wrap-break-word">{value}</dd>
    </>
  );
  const last = task.lastRunAt === null ? null : Date.parse(task.lastRunAt);
  return (
    <div className="grid grid-cols-1 gap-3 text-sm">
      <div className="flex items-start gap-2.5">
        <PixelAvatar look={view.look} className="size-7" />
        <h2 className="min-w-0 flex-1 font-medium wrap-break-word">{task.title}</h2>
      </div>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
        {fact("Lịch", scheduleText(routine))}
        {fact(
          "Lần tới",
          !isLive(task)
            ? (task.blockedByPolicy ?? "Đang tạm dừng")
            : task.nextRunAt === null
              ? "Khi có sự kiện"
              : `${whenText(Date.parse(task.nextRunAt), now)} · ${untilText(Date.parse(task.nextRunAt), now)}`,
        )}
        {fact(
          "Lần gần nhất",
          last === null ? (
            "Chưa chạy lần nào"
          ) : (
            <span className={cn(task.lastRunStatus === "failed" && "text-error-foreground")}>
              {whenText(last, now)}
              {task.lastRunStatus === "failed" ? " · Lỗi" : ""}
              {` · tổng ${task.runCount} lần`}
            </span>
          ),
        )}
        {task.lastRunStatus === "failed" && task.lastRunError
          ? fact("Lỗi", <span className="line-clamp-3">{task.lastRunError}</span>)
          : null}
        {fact(
          "Chạy ở",
          view.thread?.title ??
            (postsToThread(task) ? "Thread đã lưu trữ hoặc không còn" : "Thread mới mỗi lần"),
        )}
      </dl>
      <div className="rounded-md bg-muted px-2.5 py-2 text-muted-foreground text-xs">
        <p className="line-clamp-4 wrap-anywhere">{task.prompt}</p>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {view.thread ? (
          <Button size="xs" onClick={() => props.onOpenThread(view.thread!)}>
            Mở thread
          </Button>
        ) : null}
        {task.schedule.type === "webhook" ? null : (
          <Button
            size="xs"
            variant="outline"
            disabled={busy}
            onClick={() => void act(runRoutine(routine))}
          >
            Chạy ngay
          </Button>
        )}
        <Button
          size="xs"
          variant="outline"
          disabled={busy}
          onClick={() => void act(toggleRoutine(routine))}
        >
          {task.enabled ? "Tạm dừng" : "Bật lại"}
        </Button>
        <Button size="xs" variant="outline" onClick={() => props.onEdit(routine)}>
          Sửa…
        </Button>
      </div>
    </div>
  );
}

const hueOf = (look: CaptainLook) => LOOK_COLORS[look.color];
const tint = (color: string, isPast: boolean): CSSProperties => ({
  backgroundColor: `color-mix(in srgb, ${color} ${isPast ? 8 : 20}%, var(--background))`,
  borderInlineStartColor: color,
});

export function CalendarPage() {
  const navigate = useNavigate();
  const routines = useRoutines(useConnectedEnvironmentIds());
  const threads = useQuietThreadShells();
  const { looks } = useChosenLooks();
  const now = Date.parse(`${useNowMinute()}:00.000Z`);
  const today = dayStart(now);
  const [layout, setLayout] = useLocalStorage("t3code:calendar-layout:v1", "week", Layout);
  // Null follows today, also past midnight.
  const [asked, setAsked] = useState<number | null>(null);
  const [focused, setFocused] = useState<string | null>(null);
  const anchor = asked ?? today;
  const days = shownDays(layout, anchor);
  const runs = runsBetween(routines, days[0]!, dayStart(days.at(-1)!, 1), now);
  const runsOn = (day: number) => runs.filter((run) => dayStart(run.at) === day);
  const { timed, events, paused } = groupRoutines(routines);
  const frequent = timed.filter(({ task }) => isFrequent(task.schedule));
  const next = timed.find(({ task }) => task.nextRunAt !== null);
  const failed = routines.filter(
    ({ task }) => isLive(task) && task.lastRunStatus === "failed",
  ).length;

  const viewOf = (routine: Routine): TaskView => {
    const { environmentId, task } = routine;
    const thread = postsToThread(task)
      ? (threads.find(
          (entry) => entry.environmentId === environmentId && entry.id === task.threadId,
        ) ?? null)
      : null;
    return { thread, look: thread ? threadLook(thread, looks[thread.id]) : lookFor(task.id) };
  };
  const details = (routine: Routine) => (
    <PopoverPopup side="right" align="start" width="md" aria-label={routine.task.title}>
      <TaskDetails
        routine={routine}
        view={viewOf(routine)}
        now={now}
        onOpenThread={(thread) =>
          void navigate({
            to: "/$environmentId/$threadId",
            params: buildThreadRouteParams(scopeThreadRef(thread.environmentId, thread.id)),
          })
        }
        onEdit={({ environmentId, task }) =>
          void navigate({
            to: "/settings/scheduled-tasks",
            search: { environmentId, taskId: task.id },
          })
        }
      />
    </PopoverPopup>
  );
  const isDimmed = (routine: Routine) => focused !== null && focused !== routineKey(routine);

  const scroller = useRef<HTMLDivElement>(null);
  // The hours are drawn once the schedules have arrived.
  const isGrid = layout !== "month" && routines.length > 0;
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- The scroll position belongs to the browser, and the hours are only there once drawn.
  useEffect(() => {
    if (isGrid) scroller.current?.scrollTo({ top: OPENS_AT_HOUR * HOUR_HEIGHT });
  }, [isGrid]);

  const [ownRoutine, setOwnRoutine] = useState<ReadonlyArray<Block>>([]);
  const [larkByDay, setLarkByDay] = useState<Readonly<Record<string, ReadonlyArray<Meeting>>>>({});
  // ponytail: month stays automation-only. Lark is one call per day; add it there when a range call exists.
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- The day plan and Lark meetings come from the Companion app outside React; reads for a range no longer shown are dropped.
  useEffect(() => {
    if (layout === "month") return;
    let stop = false;
    const keys = shownDays(layout, anchor).map(dayKey);
    void (async () => {
      const [today, ...larks] = await Promise.all([
        readDay(keys[0]!).catch(() => null),
        ...keys.map((key) => readLark(key).catch(() => null)),
      ]);
      if (stop) return;
      const next: Record<string, ReadonlyArray<Meeting>> = {};
      keys.forEach((key, index) => {
        next[key] = larks[index]?.events ?? [];
      });
      setOwnRoutine(today?.routine ?? []);
      setLarkByDay(next);
    })();
    return () => {
      stop = true;
    };
  }, [layout, anchor]);
  const spansOn = (day: number) =>
    placeSpans(entriesOf(new Date(day), ownRoutine, larkByDay[dayKey(day)] ?? []), HOUR_HEIGHT);

  const event = (run: CalendarRun, style: CSSProperties, isShort: boolean) => {
    const { look } = viewOf(run.routine);
    const isPast = run.state === "done" || run.state === "failed";
    const time = <span className="shrink-0 tabular-nums">{clock(run.at)}</span>;
    return (
      <Popover key={`${routineKey(run.routine)}:${run.at}:${run.state}`}>
        <PopoverTrigger
          render={
            <button
              type="button"
              data-calendar-run={run.state}
              aria-label={`${run.routine.task.title}, ${whenText(run.at, now)}, ${STATES[run.state].label}`}
              style={{ ...style, ...tint(hueOf(look), isPast) }}
              className={cn(
                "flex min-w-0 cursor-pointer overflow-hidden rounded-sm border-s-3 px-1.5 text-left text-xs outline-none hover:brightness-95 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring dark:hover:brightness-125",
                isShort ? "items-center gap-1" : "flex-col justify-center",
                isPast && "text-muted-foreground",
                isDimmed(run.routine) && "opacity-25",
              )}
            />
          }
        >
          {isShort ? (
            time
          ) : (
            <span className="flex items-center gap-1 text-muted-foreground">
              {time}
              <StateIcon state={run.state} />
            </span>
          )}
          <span className="min-w-0 max-w-full truncate font-medium">{run.routine.task.title}</span>
          {isShort ? <StateIcon state={run.state} className="ms-auto" /> : null}
        </PopoverTrigger>
        {details(run.routine)}
      </Popover>
    );
  };

  const openDay = (day: number) => {
    setAsked(day === today ? null : day);
    setLayout("day");
  };
  const dayName = (day: number) => (
    <button
      type="button"
      aria-current={day === today ? "date" : undefined}
      aria-label={`Xem ${weekdayText(day)} ngày ${new Date(day).getDate()}`}
      onClick={() => openDay(day)}
      className={cn(
        "flex cursor-pointer items-baseline gap-1.5 rounded-md px-2 py-1.5 text-muted-foreground text-xs outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
        day === today && "text-primary",
      )}
    >
      {weekdayText(day)}
      <span
        className={cn("font-semibold text-base tabular-nums", day !== today && "text-foreground")}
      >
        {new Date(day).getDate()}
      </span>
      {runsOn(day).length > 0 ? (
        <span className="ms-auto text-muted-foreground tabular-nums">
          {runsOn(day).length}
          <span className="max-xl:hidden"> lần</span>
        </span>
      ) : null}
    </button>
  );
  const columns = { gridTemplateColumns: `3.25rem repeat(${days.length}, minmax(0, 1fr))` };
  const nowTop = ((now - today) / 3_600_000) * HOUR_HEIGHT;

  const grid = (
    <div ref={scroller} data-calendar-grid className="min-h-0 flex-1 overflow-y-auto">
      <div className="sticky top-0 z-20 border-b bg-background">
        <div className="grid" style={columns}>
          <span />
          {days.map((day) => (
            <div key={day} className="grid border-s">
              {dayName(day)}
              {spansOn(day)
                .filter((span) => span.allDay)
                .map((span) => (
                  <span key={span.id} className="truncate px-2 pb-1 text-2xs text-destructive">
                    {span.title}
                  </span>
                ))}
            </div>
          ))}
        </div>
        {frequent.length > 0 ? (
          <div className="flex flex-wrap items-center gap-1.5 border-t px-2 py-1.5 text-xs">
            <span className="text-muted-foreground">Chạy liên tục</span>
            {frequent.map((routine) => (
              <Popover key={routineKey(routine)}>
                <PopoverTrigger
                  render={
                    <button
                      type="button"
                      style={tint(hueOf(viewOf(routine).look), false)}
                      className="cursor-pointer rounded-sm border-s-3 px-1.5 py-0.5 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                    />
                  }
                >
                  {routine.task.title} · {scheduleText(routine)}
                </PopoverTrigger>
                {details(routine)}
              </Popover>
            ))}
          </div>
        ) : null}
      </div>
      {/* The room at the end holds late runs that sit below their hour. */}
      <div className="relative grid pb-16" style={columns}>
        <div className="relative" style={{ height: 24 * HOUR_HEIGHT }}>
          {HOURS.slice(1).map((hour) => (
            <span
              key={hour}
              className="absolute end-2 -translate-y-1/2 text-2xs text-muted-foreground tabular-nums"
              style={{ top: hour * HOUR_HEIGHT }}
            >
              {String(hour).padStart(2, "0")}:00
            </span>
          ))}
        </div>
        {days.map((day) => (
          <div
            key={day}
            data-calendar-day={new Date(day).getDate()}
            className={cn("relative border-s", day === today && "bg-primary/4")}
          >
            {HOURS.slice(1).map((hour) => (
              <span
                key={hour}
                aria-hidden
                className="absolute inset-x-0 border-t border-border/60"
                style={{ top: hour * HOUR_HEIGHT }}
              />
            ))}
            {spansOn(day).map((span) =>
              span.allDay ? null : (
                <Tooltip key={span.id}>
                  <TooltipTrigger
                    render={
                      <a
                        href={span.link ?? undefined}
                        data-calendar-span={span.kind}
                        style={{
                          position: "absolute",
                          insetInlineStart: span.kind === "meeting" ? "38%" : 2,
                          insetInlineEnd: 2,
                          top: span.top,
                          height: span.height,
                          zIndex: span.kind === "meeting" ? 2 : 0,
                        }}
                        className={cn(
                          "overflow-hidden rounded-sm border-s-3 px-1.5 text-left text-xs leading-tight text-foreground",
                          span.link ? "hover:brightness-95" : "pointer-events-none",
                          SPAN_CLASS[span.kind] ?? "border-muted-foreground bg-muted/60",
                        )}
                      />
                    }
                  >
                    <span className="block truncate font-medium">{span.title}</span>
                  </TooltipTrigger>
                  <TooltipPopup>{span.title}</TooltipPopup>
                </Tooltip>
              ),
            )}
            {placeRuns(runsOn(day), day, HOUR_HEIGHT).map(({ run, top, height }) =>
              event(
                run,
                { position: "absolute", insetInline: 3, top, height, zIndex: 3 },
                height < 30,
              ),
            )}
            {day === today ? (
              <span
                aria-hidden
                data-calendar-now
                className="pointer-events-none absolute inset-x-0 z-10 border-destructive border-t-2"
                style={{ top: nowTop }}
              >
                <span className="absolute -start-1 -top-1.25 size-2 rounded-full bg-destructive" />
              </span>
            ) : null}
          </div>
        ))}
      </div>
    </div>
  );

  const month = (
    <div
      data-calendar-month
      className="grid min-h-0 flex-1 grid-cols-7 auto-rows-fr overflow-y-auto"
    >
      {days.map((day) => {
        const groups = groupByTask(runsOn(day));
        // One more line than fits is shown as it is, since "+1" would take the same room.
        const shown = groups.length > MONTH_LINES + 1 ? groups.slice(0, MONTH_LINES) : groups;
        const isOther = new Date(day).getMonth() !== new Date(anchor).getMonth();
        return (
          <div
            key={day}
            data-calendar-day={new Date(day).getDate()}
            className={cn(
              "flex min-h-28 min-w-0 flex-col gap-0.5 border-e border-b px-1 pb-1",
              day === today && "bg-primary/4",
              isOther && "opacity-50",
            )}
          >
            {dayName(day)}
            {shown.map(({ run, count }) => (
              <div key={routineKey(run.routine)} className="flex min-w-0 items-center gap-1">
                <div className="grid min-w-0 flex-1">{event(run, { height: 20 }, true)}</div>
                {count > 1 ? (
                  <span className="text-2xs text-muted-foreground tabular-nums">×{count}</span>
                ) : null}
              </div>
            ))}
            {groups.length > shown.length ? (
              <button
                type="button"
                onClick={() => openDay(day)}
                className="cursor-pointer rounded-sm px-1.5 text-left text-muted-foreground text-xs outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
              >
                +{groups.length - shown.length} việc nữa
              </button>
            ) : null}
          </div>
        );
      })}
    </div>
  );

  const listed = (routine: Routine) => {
    const { task } = routine;
    const key = routineKey(routine);
    const at = isLive(task) && task.nextRunAt !== null ? Date.parse(task.nextRunAt) : null;
    return (
      <li key={key}>
        <Popover
          open={focused === key}
          onOpenChange={(open) => {
            setFocused(open ? key : null);
            // Shows the range with the next run, so its place in the week is in view too.
            if (open && at !== null) setAsked(dayStart(at) === today ? null : dayStart(at));
          }}
        >
          <PopoverTrigger
            render={
              <button
                type="button"
                data-calendar-task={task.id}
                className={cn(
                  "flex w-full min-w-0 cursor-pointer items-start gap-2.5 rounded-lg px-2 py-1.5 text-left outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring aria-expanded:bg-accent",
                  !isLive(task) && "opacity-60",
                )}
              />
            }
          >
            <PixelAvatar look={viewOf(routine).look} className="mt-0.5 size-6" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm">{task.title}</span>
              <span className="block truncate text-muted-foreground text-xs">
                {scheduleText(routine)}
              </span>
              {at === null ? null : (
                <span className="block truncate text-xs">
                  {whenText(at, now)}
                  <span className="text-muted-foreground"> · {untilText(at, now)}</span>
                </span>
              )}
              {isLive(task) && task.lastRunStatus === "failed" ? (
                <span className="flex items-center gap-1 text-error-foreground text-xs">
                  <CircleAlertIcon aria-hidden className="size-3" />
                  Lần gần nhất bị lỗi
                </span>
              ) : null}
            </span>
          </PopoverTrigger>
          {details(routine)}
        </Popover>
      </li>
    );
  };
  const group = (label: string, icon: ReactNode, items: ReadonlyArray<Routine>) =>
    items.length === 0 ? null : (
      <section>
        <h2 className="flex items-center gap-1.5 px-2 pt-3 pb-1 font-medium text-muted-foreground text-xs">
          {icon}
          {label}
          <span className="tabular-nums">{items.length}</span>
        </h2>
        <ul>{items.map(listed)}</ul>
      </section>
    );

  return (
    <SidebarInset
      {...workspaceAreaProps("calendar", 1)}
      className="h-dvh min-h-0 overflow-hidden overscroll-y-none"
    >
      <div className="flex min-h-0 min-w-0 flex-1 flex-col bg-background">
        <WorkspacePageHeader electron={isElectron} className="border-b">
          <h1 className="shrink-0 font-medium text-sm">Calendar</h1>
          <div className="flex shrink-0 items-center gap-1">
            <Button size="xs" variant="outline" onClick={() => setAsked(null)}>
              Hôm nay
            </Button>
            <Button
              size="icon-xs"
              variant="ghost"
              aria-label="Trước"
              onClick={() => setAsked(step(layout, anchor, -1))}
            >
              <ChevronLeftIcon />
            </Button>
            <Button
              size="icon-xs"
              variant="ghost"
              aria-label="Sau"
              onClick={() => setAsked(step(layout, anchor, 1))}
            >
              <ChevronRightIcon />
            </Button>
          </div>
          <p data-calendar-range className="shrink-0 font-medium text-sm tabular-nums">
            {rangeText(layout, anchor)}
          </p>
          <p className="min-w-0 flex-1 truncate text-muted-foreground text-xs max-lg:invisible">
            {next?.task.nextRunAt
              ? `Tiếp theo: ${next.task.title} · ${whenText(Date.parse(next.task.nextRunAt), now)} · ${untilText(Date.parse(next.task.nextRunAt), now)}`
              : null}
            {failed > 0 ? (
              <span className="text-error-foreground">{` · ${failed} việc lỗi`}</span>
            ) : null}
          </p>
          <ToggleGroup
            size="xs"
            aria-label="Kiểu lịch"
            value={[layout]}
            onValueChange={([value]) => value && setLayout(value as CalendarLayout)}
          >
            {LAYOUTS.map(({ value, label }) => (
              <ToggleGroupItem key={value} value={value}>
                {label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </WorkspacePageHeader>
        {routines.length === 0 ? (
          <div className="flex min-h-0 flex-1 items-center justify-center p-6">
            <PageEmptyState
              icon={<CalendarDaysIcon />}
              title="Chưa có automation nào"
              description="Nhờ một agent làm việc gì đó mỗi ngày, lịch sẽ hiện ở đây."
            />
          </div>
        ) : (
          <div className="flex min-h-0 flex-1">
            <aside
              aria-label="Danh sách automation"
              className="flex w-68 shrink-0 flex-col overflow-y-auto border-e px-2 pb-3 max-lg:hidden @max-3xl/panel:hidden"
            >
              {group("Chạy theo lịch", <CalendarDaysIcon className="size-3.5" />, timed)}
              {group("Chạy khi có sự kiện", <WebhookIcon className="size-3.5" />, events)}
              {paused.length > 0 ? (
                <details className="pt-2">
                  <summary className="cursor-pointer rounded-md px-2 py-1 font-medium text-muted-foreground text-xs outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
                    Đang tắt {paused.length}
                  </summary>
                  <ul>{paused.map(listed)}</ul>
                </details>
              ) : null}
              <p className="mt-auto px-2 pt-4 text-muted-foreground text-xs">
                T3 chỉ lưu lần chạy gần nhất của mỗi việc, nên ngày đã qua không hiện đủ các lần.
              </p>
              <Button
                size="xs"
                variant="outline"
                className="mx-2 mt-2"
                onClick={() => void navigate({ to: "/settings/scheduled-tasks", search: {} })}
              >
                Quản lý lịch
              </Button>
            </aside>
            {layout === "month" ? month : grid}
          </div>
        )}
      </div>
    </SidebarInset>
  );
}
