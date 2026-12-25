/* oxlint-disable t3code/no-untranslated-copy -- This belongs to a personal fork and is Vietnamese by design. */
import { CalendarClockIcon, RefreshCwIcon } from "lucide-react";
import { useEffect } from "react";

import { useNowMinute } from "../../hooks/useNowMinute";
import { PageEmptyState } from "../PageEmptyState";
import { Button } from "../ui/button";
import { Dialog, DialogHeader, DialogPanel, DialogPopup, DialogTitle } from "../ui/dialog";
import { ToggleGroup, ToggleGroupItem } from "../ui/toggle-group";
import { FocusTab } from "./FocusTab";
import { MemoryTab } from "./MemoryTab";
import { clockText, entriesOf, lengthText, nowAndNext } from "./myday.logic";
import { refreshMemory } from "./memoryStore";
import { type DayTab, openDay, refreshMyDay, useDayPopup, useMyDay } from "./mydayStore";
import { RoutineTab } from "./RoutineTab";
import { TodayTab } from "./TodayTab";

const TABS = [
  { value: "today", label: "Hôm nay" },
  { value: "focus", label: "Tập trung" },
  { value: "routine", label: "Lịch tuần" },
  { value: "memory", label: "Trí nhớ" },
] as const satisfies ReadonlyArray<{ readonly value: DayTab; readonly label: string }>;
const REFRESH_MS = 60_000;
const longDate = new Intl.DateTimeFormat("vi-VN", {
  weekday: "long",
  day: "numeric",
  month: "long",
});

/** The user's day: a row at the foot of the sidebar, and the popup it opens. */
export function MyDay() {
  const { isOpen, tab: asked } = useDayPopup();
  const hasMemory = useMyDay((state) => state.hasMemory);
  const tab = asked === "memory" && !hasMemory ? "today" : asked;
  const isOffline = useMyDay((state) => state.isOffline);
  const hasCompanion = useMyDay((state) => state.hasCompanion);
  const routine = useMyDay((state) => state.routine);
  const lark = useMyDay((state) => state.lark);
  const now = new Date(`${useNowMinute()}:00.000Z`);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- polls the helper app on this Mac, which has no way to push
  useEffect(() => {
    void refreshMyDay();
    const timer = window.setInterval(() => void refreshMyDay(), REFRESH_MS);
    return () => window.clearInterval(timer);
  }, []);

  // The check above keeps running, so the row appears as soon as the helper is installed.
  if (!hasCompanion) return null;

  const minute = now.getHours() * 60 + now.getMinutes();
  const entries = entriesOf(now, routine, lark?.events ?? []);
  const { now: current, next } = nowAndNext(entries, minute);
  const title = isOffline
    ? "Chưa kết nối"
    : (current?.title ?? (next ? `Tiếp: ${next.title}` : "Hết lịch hôm nay"));
  const detail = current
    ? `còn ${lengthText(current.to - minute)}`
    : next
      ? clockText(next.from)
      : null;
  return (
    <>
      <button
        type="button"
        onClick={() => openDay()}
        aria-label={`Ngày của anh: ${title}${detail ? `, ${detail}` : ""}. Mở lịch`}
        className="flex h-9 w-full min-w-0 cursor-pointer items-center gap-2 rounded-lg px-2 text-left outline-none hover:bg-sidebar-row-hover focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
      >
        <span className="min-w-0 flex-1">
          <span className="block truncate text-3xs text-sidebar-muted-foreground tabular-nums">
            Ngày của anh{detail ? ` · ${detail}` : ""}
          </span>
          <span className="block truncate font-medium text-sidebar-foreground text-xs">
            {title}
          </span>
        </span>
        <CalendarClockIcon className="size-4 shrink-0 text-sidebar-muted-foreground" />
      </button>
      <Dialog open={isOpen} onOpenChange={(next) => useDayPopup.setState({ isOpen: next })}>
        <DialogPopup className="sm:max-w-4xl">
          <DialogHeader>
            <DialogTitle>Ngày của anh, {longDate.format(now)}</DialogTitle>
            <div className="flex items-center gap-2">
              <ToggleGroup
                aria-label="Phần"
                value={[tab]}
                onValueChange={([value]) => value && useDayPopup.setState({ tab: value as DayTab })}
              >
                {TABS.filter(({ value }) => value !== "memory" || hasMemory).map(
                  ({ value, label }) => (
                    <ToggleGroupItem key={value} value={value}>
                      {label}
                    </ToggleGroupItem>
                  ),
                )}
              </ToggleGroup>
              <Button
                size="icon-xs"
                variant="ghost"
                aria-label="Đọc lại"
                onClick={() => {
                  void refreshMyDay(true);
                  if (tab === "memory") void refreshMemory();
                }}
              >
                <RefreshCwIcon />
              </Button>
            </div>
          </DialogHeader>
          <DialogPanel>
            {isOffline ? (
              <PageEmptyState
                icon={<CalendarClockIcon />}
                title="T3 Companion chưa chạy"
                description="Lịch và phần nhắc sao nhãng nằm trong chương trình này trên máy Mac của anh."
              />
            ) : tab === "today" ? (
              <TodayTab entries={entries} minute={minute} />
            ) : tab === "focus" ? (
              <FocusTab />
            ) : tab === "routine" ? (
              <RoutineTab />
            ) : (
              <MemoryTab />
            )}
          </DialogPanel>
        </DialogPopup>
      </Dialog>
    </>
  );
}
