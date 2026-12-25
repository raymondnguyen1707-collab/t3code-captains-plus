/* oxlint-disable t3code/no-untranslated-copy -- This belongs to a personal fork and is Vietnamese by design. */
import { ArrowUpRightIcon, GraduationCapIcon } from "lucide-react";

import { cn } from "~/lib/utils";
import { webUrl } from "../news/news.logic";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { Checkbox } from "../ui/checkbox";
import { stackedThreadToast, toastManager } from "../ui/toast";
import { clockText, type Entry, nowAndNext } from "./myday.logic";
import { markDone, useMyDay } from "./mydayStore";

const KIND_LOOK = {
  plan: { label: "Kế hoạch", bar: "bg-info" },
  learn: { label: "Học", bar: "bg-warning" },
  focus: { label: "Tập trung", bar: "bg-primary" },
  work: { label: "Công việc", bar: "bg-primary/50" },
  break: { label: "Nghỉ", bar: "bg-success" },
  review: { label: "Tổng kết", bar: "bg-info" },
  personal: { label: "Cá nhân", bar: "bg-success" },
  meeting: { label: "Lịch Lark", bar: "bg-destructive" },
} as const;

export const showSaveError = (error: unknown) =>
  toastManager.add(
    stackedThreadToast({
      type: "error",
      title: "Chưa lưu được",
      description: error instanceof Error ? error.message : "T3 Companion không trả lời.",
    }),
  );
const mark = (id: string, isDone: boolean) => void markDone(id, isDone).catch(showSaveError);

function Timeline({
  entries,
  minute,
}: {
  readonly entries: ReadonlyArray<Entry>;
  readonly minute: number;
}) {
  const done = useMyDay((state) => state.done);
  const { now } = nowAndNext(entries, minute);
  if (entries.length === 0)
    return (
      <p className="text-muted-foreground text-sm">Hôm nay không có lịch. Nghỉ ngơi nhé anh.</p>
    );
  return (
    <ol className="grid grid-cols-1 gap-1">
      {entries.map((entry) => {
        const isDone = done.includes(entry.id);
        const isNow = entry === now;
        const look = KIND_LOOK[entry.kind];
        return (
          <li
            key={entry.id}
            aria-current={isNow ? "time" : undefined}
            className={cn(
              "flex items-center gap-3 rounded-lg border border-transparent px-2 py-2",
              isNow && "border-border bg-accent/50",
            )}
          >
            <span className="w-24 shrink-0 text-muted-foreground text-xs tabular-nums">
              {clockText(entry.from)}–{clockText(entry.to)}
            </span>
            <span className={cn("h-8 w-1 shrink-0 rounded-full", look.bar)} aria-hidden />
            <span className="min-w-0 flex-1">
              <span
                className={cn(
                  "block truncate font-medium text-sm",
                  (isDone || entry.to <= minute) && "text-muted-foreground",
                  isDone && "line-through",
                )}
              >
                {entry.title}
              </span>
              <span className="block text-muted-foreground text-xs">
                {look.label}
                {isNow ? `, đang diễn ra, còn ${entry.to - minute} phút` : ""}
              </span>
            </span>
            {entry.link && webUrl(entry.link) ? (
              <Button
                size="xs"
                variant="ghost"
                render={<a href={entry.link} target="_blank" rel="noreferrer noopener" />}
              >
                Mở
              </Button>
            ) : null}
            {entry.kind === "break" ? null : (
              <Checkbox
                aria-label={`Xong: ${entry.title}`}
                checked={isDone}
                onCheckedChange={(checked) => mark(entry.id, checked)}
              />
            )}
          </li>
        );
      })}
    </ol>
  );
}

function CheckRow(props: { readonly id: string; readonly title: string; readonly note?: string }) {
  const isDone = useMyDay((state) => state.done.includes(props.id));
  return (
    <label className="flex cursor-pointer items-start gap-3 text-sm">
      <Checkbox
        className="mt-0.5"
        checked={isDone}
        onCheckedChange={(checked) => mark(props.id, checked)}
      />
      <span className="min-w-0">
        <span className={cn("block", isDone && "text-muted-foreground line-through")}>
          {props.title}
        </span>
        {props.note ? (
          <span className="block text-muted-foreground text-xs">{props.note}</span>
        ) : null}
      </span>
    </label>
  );
}

function Suggestions() {
  const plan = useMyDay((state) => state.plan);
  const isPlanBroken = useMyDay((state) => state.isPlanBroken);
  if (plan === null)
    return (
      <p className="text-muted-foreground text-sm">
        {isPlanBroken
          ? "Trợ lý đã viết kế hoạch nhưng sai định dạng, nên chưa hiện được."
          : "Chưa có đề xuất cho hôm nay. Anh gọi trợ lý và nói “kế hoạch hôm nay” là em viết ạ."}
      </p>
    );
  const lessonUrl = webUrl(plan.learning?.url);
  return (
    <div className="grid gap-5">
      <p className="text-sm">{plan.note}</p>
      {plan.priorities.length > 0 ? (
        <section className="grid gap-2">
          <h3 className="font-semibold text-sm">Việc quan trọng</h3>
          {plan.priorities.map(({ id, title, why }) => (
            <CheckRow key={id} id={id} title={title} note={why} />
          ))}
        </section>
      ) : null}
      {plan.learning && lessonUrl ? (
        <section className="grid gap-2">
          <h3 className="font-semibold text-sm">Học hôm nay</h3>
          <div className="grid gap-2 rounded-xl border bg-card p-3">
            <span className="flex items-center gap-2 text-muted-foreground text-xs">
              <GraduationCapIcon className="size-4" />
              <Badge variant="warning">
                {plan.learning.kind === "video" ? "Video" : "Bài viết"}
              </Badge>
              {plan.learning.minutes} phút, {new URL(lessonUrl).host.replace(/^www\./, "")}
            </span>
            <span className="font-medium text-sm">{plan.learning.title}</span>
            <span className="text-muted-foreground text-sm">{plan.learning.why}</span>
            <span className="flex items-center justify-between gap-2">
              <CheckRow id="learning" title="Đã học xong" />
              <Button
                size="sm"
                variant="outline"
                render={<a href={lessonUrl} target="_blank" rel="noreferrer noopener" />}
              >
                Mở bài
                <ArrowUpRightIcon />
              </Button>
            </span>
          </div>
        </section>
      ) : null}
      {plan.habits.length > 0 ? (
        <section className="grid gap-2">
          <h3 className="font-semibold text-sm">Thói quen</h3>
          {plan.habits.map(({ id, title }) => (
            <CheckRow key={id} id={id} title={title} />
          ))}
        </section>
      ) : null}
      {plan.review ? (
        <section className="grid gap-2">
          <h3 className="font-semibold text-sm">Tổng kết</h3>
          <p className="whitespace-pre-line text-sm">{plan.review}</p>
        </section>
      ) : null}
    </div>
  );
}

function LarkTasks() {
  const lark = useMyDay((state) => state.lark);
  if (lark === null) return <p className="text-muted-foreground text-sm">Đang đọc Lark…</p>;
  if (!lark.calendarOk || !lark.tasksOk)
    return (
      <p className="text-sm text-warning-foreground">
        Không đọc được {lark.calendarOk ? "Lark Task" : lark.tasksOk ? "Lark Calendar" : "Lark"}.
        Lịch bên trên có thể thiếu.
      </p>
    );
  if (lark.tasks.length === 0)
    return <p className="text-muted-foreground text-sm">Lark Task không có việc nào đang mở.</p>;
  return (
    <ul className="grid list-disc gap-1 ps-5 text-sm">
      {lark.tasks.map((task) => (
        <li key={task.id}>
          {task.link && webUrl(task.link) ? (
            <a className="underline" href={task.link} target="_blank" rel="noreferrer noopener">
              {task.title}
            </a>
          ) : (
            task.title
          )}
        </li>
      ))}
    </ul>
  );
}

export function TodayTab(props: {
  readonly entries: ReadonlyArray<Entry>;
  readonly minute: number;
}) {
  // The light helper has no assistant to make suggestions.
  const isLite = useMyDay((state) => state.isLite);
  return (
    <div className={cn("grid gap-8", !isLite && "md:grid-cols-2")}>
      <section className="grid min-w-0 grid-cols-1 content-start gap-3" aria-label="Lịch hôm nay">
        <h2 className="font-semibold text-sm">Lịch hôm nay</h2>
        <Timeline entries={props.entries} minute={props.minute} />
        <h3 className="mt-2 font-semibold text-sm">Việc trên Lark</h3>
        <LarkTasks />
      </section>
      {isLite ? null : (
        <section
          className="grid min-w-0 grid-cols-1 content-start gap-3"
          aria-label="Trợ lý đề xuất"
        >
          <h2 className="font-semibold text-sm">Trợ lý đề xuất</h2>
          <Suggestions />
        </section>
      )}
    </div>
  );
}
