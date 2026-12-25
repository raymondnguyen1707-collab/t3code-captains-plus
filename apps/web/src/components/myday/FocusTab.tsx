/* oxlint-disable t3code/no-untranslated-copy -- This belongs to a personal fork and is Vietnamese by design. */
import { cn } from "~/lib/utils";
import { askActivityPermission, forgetActivity, pauseActivity } from "../companion/companion";
import { Button } from "../ui/button";
import { Switch } from "../ui/switch";
import { lengthText } from "./myday.logic";
import { refreshMyDay, useMyDay } from "./mydayStore";
import { showSaveError } from "./TodayTab";

const KINDS = [
  { kind: "work", label: "Làm việc", color: "bg-primary" },
  { kind: "learning", label: "Học", color: "bg-warning" },
  { kind: "music", label: "Nghe nhạc", color: "bg-success" },
  { kind: "distraction", label: "Sao nhãng", color: "bg-destructive" },
] as const;
const colorOf = (kind: string) => KINDS.find((entry) => entry.kind === kind)?.color ?? "bg-muted";
const act = (work: Promise<unknown>) => void work.then(() => refreshMyDay()).catch(showSaveError);

/** Where today's time at this Mac went, and what the reminder can see. */
export function FocusTab() {
  const activity = useMyDay((state) => state.activity);
  const day = useMyDay((state) => state.day);
  if (activity === null) return <p className="text-muted-foreground text-sm">Đang đọc…</p>;
  const seconds = (kind: string) => activity.totals[kind] ?? 0;
  const total = KINDS.reduce((sum, { kind }) => sum + seconds(kind), 0);
  const asking = activity.browsers.filter(({ state }) => state === "ask");
  const denied = activity.browsers.filter(({ state }) => state === "denied");
  return (
    <div className="grid gap-5 text-sm">
      {asking.length > 0 ? (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border bg-card p-3">
          <p className="min-w-0 flex-1 basis-60">
            Chưa đọc được tab đang mở của {asking.map(({ name }) => name).join(", ")}, nên chưa biết
            anh đang xem trang nào.
          </p>
          <Button size="sm" onClick={() => act(askActivityPermission())}>
            Cho phép đọc tab
          </Button>
        </div>
      ) : null}
      {denied.length > 0 ? (
        <p className="rounded-xl border bg-card p-3">
          macOS đang chặn đọc tab của {denied.map(({ name }) => name).join(", ")}. Bật lại ở System
          Settings, Privacy & Security, Automation, T3 Companion.
        </p>
      ) : null}
      <section className="grid gap-3" aria-label="Thời gian hôm nay">
        <h2 className="font-semibold">Hôm nay ở máy {lengthText(total / 60)}</h2>
        {total > 0 ? (
          <div className="flex h-3 overflow-hidden rounded-full bg-muted" aria-hidden>
            {KINDS.map(({ kind, color }) => (
              <span
                key={kind}
                className={color}
                style={{ width: `${(seconds(kind) / total) * 100}%` }}
              />
            ))}
          </div>
        ) : null}
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {KINDS.map(({ kind, label, color }) => (
            <div key={kind}>
              <dt className="flex items-center gap-2 text-muted-foreground text-xs">
                <span className={cn("size-2 rounded-full", color)} aria-hidden />
                {label}
              </dt>
              <dd className="font-medium tabular-nums">{lengthText(seconds(kind) / 60)}</dd>
            </div>
          ))}
        </dl>
      </section>
      {activity.top.length > 0 ? (
        <section className="grid gap-2" aria-label="Dùng nhiều nhất">
          <h2 className="font-semibold">Dùng nhiều nhất</h2>
          <ul className="grid gap-1">
            {activity.top.map(({ name, kind, seconds: spent }) => (
              <li key={`${kind}|${name}`} className="flex items-center gap-2">
                <span className={cn("size-2 shrink-0 rounded-full", colorOf(kind))} aria-hidden />
                <span className="min-w-0 flex-1 truncate">{name}</span>
                <span className="text-muted-foreground tabular-nums">{lengthText(spent / 60)}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <section className="grid gap-3 border-t pt-4" aria-label="Nhắc sao nhãng">
        <label className="flex cursor-pointer items-center justify-between gap-3">
          <span>
            <span className="block font-medium">
              Nhắc khi sao nhãng quá {lengthText(activity.limitSeconds / 60)}
            </span>
            <span className="block text-muted-foreground text-xs">
              Tính mạng xã hội và YouTube không phải nhạc, trong giờ làm việc. Bài học hôm nay và
              nghe nhạc không tính. Đang cộng dồn {lengthText(activity.streakSeconds / 60)}.
            </span>
          </span>
          <Switch
            checked={!activity.isPaused}
            onCheckedChange={(isOn) => act(pauseActivity(!isOn))}
          />
        </label>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="min-w-0 flex-1 basis-60 text-muted-foreground text-xs">
            Chỉ lưu tên app, tên miền và tiêu đề tab trên máy này, giữ 30 ngày. Cửa sổ ẩn danh chỉ
            ghi thời gian, không ghi trang nào. Không ghi nội dung trang hay phím gõ.
          </p>
          <Button size="xs" variant="ghost" onClick={() => act(forgetActivity(day))}>
            Xóa dữ liệu hôm nay
          </Button>
        </div>
      </section>
    </div>
  );
}
