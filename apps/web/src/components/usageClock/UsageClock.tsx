/* oxlint-disable t3code/no-untranslated-copy -- This belongs to a personal fork and is Vietnamese by design. */
import type { MergedUsage } from "@t3tools/shared/usageMerge";
import { type PointerEvent, useState } from "react";

import { useLocalStorage } from "../../hooks/useLocalStorage";
import { useNowMinute } from "../../hooks/useNowMinute";
import { cn } from "../../lib/utils";
import { Popover, PopoverPopup, PopoverTitle, PopoverTrigger } from "../ui/popover";
import {
  addDays,
  BIN_SECONDS,
  binAtPoint,
  binLabel,
  binOf,
  BINS_PER_DAY,
  dayKey,
  EMPTY_LOG,
  formatUse,
  hourlySeconds,
  totalSeconds,
  type UsageDay,
  UsageLog,
} from "./usageClock.logic";
import { SpendDetails, spendText, useTodaySpend } from "./TodaySpend";
import { USAGE_LOG_KEY } from "./usageTracker";

const WEEKDAYS = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];

/** Time spent in the app today, at the foot of the sidebar. It opens the 24-hour dial. */
export function UsageClock() {
  const [log] = useLocalStorage(USAGE_LOG_KEY, EMPTY_LOG, UsageLog);
  const now = new Date(`${useNowMinute()}:00.000Z`);
  const today = log[dayKey(now)];
  const hours = hourlySeconds(today).map((seconds, hour) => ({ hour, seconds }));
  const total = formatUse(totalSeconds(today));
  const spend = useTodaySpend(now);
  const spent = spendText(spend.merged);
  return (
    <Popover onOpenChange={(open) => open && spend.refresh()}>
      <PopoverTrigger
        render={
          <button
            type="button"
            aria-label={`Hôm nay anh dùng T3 ${total}${spent ? `, ${spent}` : ""}. Mở đồng hồ`}
            className="flex h-9 w-full min-w-0 cursor-pointer items-center gap-2 rounded-lg px-2 text-left outline-none hover:bg-sidebar-row-hover focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring data-popup-open:bg-sidebar-row-hover"
          />
        }
      >
        <span className="min-w-0 flex-1">
          <span className="block truncate text-3xs text-sidebar-muted-foreground tabular-nums">
            {spent ? `Hôm nay ${total}` : "Hôm nay"}
          </span>
          <span className="block truncate font-medium text-sidebar-foreground text-xs tabular-nums">
            {spent ?? total}
          </span>
        </span>
        <svg viewBox="0 0 95 20" className="h-5 w-14 shrink-0" aria-hidden>
          {hours.map(({ hour, seconds }) => {
            const height = seconds > 0 ? Math.max(3, (seconds / 3600) * 20) : 1.5;
            return (
              <rect
                key={hour}
                x={hour * 4}
                y={20 - height}
                width={2.5}
                height={height}
                rx={1}
                className={cn(
                  seconds > 0 ? "fill-primary" : "fill-sidebar-muted-foreground opacity-30",
                  hour === now.getHours() && seconds === 0 && "opacity-100",
                )}
              />
            );
          })}
        </svg>
      </PopoverTrigger>
      <PopoverPopup side="top" align="start" sideOffset={8} width="md">
        <UsageClockDetails
          log={log}
          now={now}
          spend={spend.merged}
          spendPending={spend.isPending}
        />
      </PopoverPopup>
    </Popover>
  );
}

function UsageClockDetails(props: {
  readonly log: UsageLog;
  readonly now: Date;
  readonly spend: MergedUsage | null;
  readonly spendPending: boolean;
}) {
  const { log, now, spend } = props;
  const today = log[dayKey(now)];
  const yesterday = log[dayKey(addDays(now, -1))];
  const firstDay = Object.keys(log).toSorted()[0];
  const week = Array.from({ length: 7 }, (_, index) => {
    const date = addDays(now, index - 6);
    return { date, seconds: totalSeconds(log[dayKey(date)]) };
  });
  const used = week.filter((day) => day.seconds > 0);
  const average = used.reduce((sum, day) => sum + day.seconds, 0) / Math.max(1, used.length);
  const longest = Math.max(1, ...week.map((day) => day.seconds));
  return (
    <div className="flex flex-col gap-4">
      <PopoverTitle>Thời gian dùng T3 hôm nay</PopoverTitle>
      <Dial today={today} yesterday={yesterday} now={now} />
      <SpendDetails spend={spend} isPending={props.spendPending} />
      <section aria-label="7 ngày gần nhất">
        <div className="flex justify-between text-muted-foreground text-xs">
          <span>7 ngày gần nhất</span>
          <span className="tabular-nums">Trung bình {formatUse(average)}</span>
        </div>
        <ul className="mt-2 flex h-20 gap-1.5">
          {week.map(({ date, seconds }, index) => (
            <li
              key={dayKey(date)}
              className="flex flex-1 flex-col items-center justify-end gap-1"
              aria-label={`${WEEKDAYS[date.getDay()]} ${date.getDate()}/${date.getMonth() + 1}: ${formatUse(seconds)}`}
            >
              <span className="text-3xs text-muted-foreground tabular-nums">
                {seconds >= 60 ? shortUse(seconds) : ""}
              </span>
              <span
                className={cn(
                  "min-h-0.5 w-full rounded-sm",
                  index === 6 ? "bg-primary" : "bg-muted-foreground/40",
                )}
                style={{ height: `${(seconds / longest) * 60}%` }}
              />
              <span
                className={cn("text-3xs", index === 6 ? "font-medium" : "text-muted-foreground")}
              >
                {WEEKDAYS[date.getDay()]}
              </span>
            </li>
          ))}
        </ul>
      </section>
      <p className="text-muted-foreground text-xs">
        Chỉ tính khi cửa sổ T3 đang ở phía trước và anh vừa thao tác trong 5 phút.
        {firstDay
          ? ` Bắt đầu đếm từ ${Number(firstDay.slice(8))}/${Number(firstDay.slice(5, 7))}.`
          : ""}
      </p>
    </div>
  );
}

/** "3g42" fits above a bar, where the full words do not. */
function shortUse(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  return minutes < 60
    ? `${minutes}p`
    : `${Math.floor(minutes / 60)}g${String(minutes % 60).padStart(2, "0")}`;
}

const INNER = 54;
const OUTER = 100;

/** A line outward from the center at `turn` of a full circle, clockwise from the top. */
function ray(turn: number, from: number, to: number) {
  const angle = turn * 2 * Math.PI;
  const [x, y] = [Math.sin(angle), -Math.cos(angle)];
  return { x1: x * from, y1: y * from, x2: x * to, y2: y * to };
}

/** A 24-hour dial with a bar for each quarter hour, after the radial clock of Bklit UI. */
function Dial(props: {
  readonly today: UsageDay | undefined;
  readonly yesterday: UsageDay | undefined;
  readonly now: Date;
}) {
  const { today, yesterday, now } = props;
  const [hovered, setHovered] = useState<number | null>(null);
  const nowBin = binOf(now);
  const total = totalSeconds(today);
  const change = total - totalSeconds(yesterday, nowBin);
  const nowTurn = (now.getHours() * 60 + now.getMinutes()) / 1440;
  const onPointerMove = (event: PointerEvent<SVGSVGElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    setHovered(
      binAtPoint(
        event.clientX - box.left - box.width / 2,
        event.clientY - box.top - box.height / 2,
      ),
    );
  };
  const bars = (day: UsageDay | undefined, className: string) =>
    Object.entries(day ?? {}).map(([bin, seconds]) => (
      <line
        key={bin}
        {...ray(
          (Number(bin) + 0.5) / BINS_PER_DAY,
          INNER,
          INNER + Math.max(2, (seconds / BIN_SECONDS) * (OUTER - INNER)),
        )}
        strokeWidth={2.4}
        className={cn(className, hovered !== null && hovered !== Number(bin) && "opacity-40")}
      />
    ));
  return (
    <div className="relative mx-auto w-full max-w-64">
      <svg
        viewBox="-134 -134 268 268"
        role="img"
        aria-label={`Hôm nay ${formatUse(total)}, chia theo 24 giờ`}
        onPointerMove={onPointerMove}
        onPointerLeave={() => setHovered(null)}
      >
        <rect x={-134} y={-134} width={268} height={268} fill="transparent" />
        {[INNER, (INNER + OUTER) / 2, OUTER].map((radius) => (
          <circle
            key={radius}
            r={radius}
            fill="none"
            className="stroke-border"
            strokeWidth={0.75}
          />
        ))}
        {Array.from({ length: BINS_PER_DAY }, (_, bin) => (
          <line
            key={bin}
            {...ray(bin / BINS_PER_DAY, bin % 4 === 0 ? 106 : 109, 113)}
            strokeWidth={bin % 24 === 0 ? 1.5 : 0.75}
            className={cn(
              "stroke-muted-foreground",
              bin % 24 !== 0 && (bin % 4 === 0 ? "opacity-70" : "opacity-35"),
            )}
          />
        ))}
        {["00", "06", "12", "18"].map((label, index) => {
          const { x2, y2 } = ray(index / 4, 0, 124);
          return (
            <text
              key={label}
              x={x2}
              y={y2}
              textAnchor="middle"
              dominantBaseline="central"
              fontSize={11}
              className="fill-muted-foreground tabular-nums"
            >
              {label}
            </text>
          );
        })}
        {bars(yesterday, "stroke-muted-foreground/30")}
        {bars(today, "stroke-primary")}
        <line {...ray(nowTurn, INNER, 113)} strokeWidth={1} className="stroke-foreground" />
        <circle
          cx={ray(nowTurn, 0, 113).x2}
          cy={ray(nowTurn, 0, 113).y2}
          r={2.5}
          className="fill-foreground"
        />
      </svg>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
        {hovered === null ? (
          <>
            <DialTotal seconds={total} />
            {yesterday ? (
              <span className="mt-0.5 text-3xs text-muted-foreground tabular-nums">
                {Math.abs(change) < 60
                  ? "bằng"
                  : `${change > 0 ? "+" : "−"}${shortUse(Math.abs(change))} so với`}
                <br />
                giờ này hôm qua
              </span>
            ) : null}
          </>
        ) : (
          <>
            <DialTotal seconds={today?.[hovered] ?? 0} />
            <span className="mt-0.5 text-3xs text-muted-foreground tabular-nums">
              {binLabel(hovered)}
            </span>
          </>
        )}
      </div>
    </div>
  );
}

function DialTotal({ seconds }: { readonly seconds: number }) {
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  return (
    <span className="font-semibold text-xl leading-none tabular-nums">
      {hours > 0 ? (
        <>
          {hours}
          <span className="mr-1 font-normal text-muted-foreground text-xs">g</span>
        </>
      ) : null}
      {minutes % 60}
      <span className="font-normal text-muted-foreground text-xs">p</span>
    </span>
  );
}
