/* oxlint-disable t3code/no-untranslated-copy -- This belongs to a personal fork and is Vietnamese by design. */
import { BrainIcon, PencilIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { useEffect, useState } from "react";

import {
  addMemory,
  editMemory,
  forget,
  type Layer,
  type Measures,
  type Memory,
  type MemoryItem,
} from "../companion/memory";
import { forgetLesson, useLessons } from "../assistant/lessons";
import { PageEmptyState } from "../PageEmptyState";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from "../ui/select";
import { Textarea } from "../ui/textarea";
import { durationText, kindText, LAYERS } from "./memory.logic";
import { change, MEASURED_DAYS, refreshMemory, useMemory } from "./memoryStore";
import { lengthText } from "./myday.logic";
import { confirmForget, Section } from "./MemorySection";
import { SkillSection } from "./SkillSection";
import { WatchSection } from "./WatchSection";

const REFRESH_MS = 15_000;

/** Writes a new memory, or corrects one. */
function MemoryForm(props: { readonly item?: MemoryItem; readonly onClose: () => void }) {
  const { item, onClose } = props;
  const [text, setText] = useState(item?.text ?? "");
  const [layer, setLayer] = useState<Layer>(item?.layer ?? "preference");
  const [isSaving, setIsSaving] = useState(false);
  const save = async () => {
    setIsSaving(true);
    const isDone = await change(() =>
      item ? editMemory(item.id, layer, text) : addMemory(layer, text),
    );
    setIsSaving(false);
    if (isDone) onClose();
  };
  return (
    <form
      className="grid gap-2 rounded-xl border bg-card p-3"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <Textarea
        aria-label="Điều cần nhớ"
        placeholder="Ví dụ: trả lời anh dưới 30 từ khi đang họp"
        maxLength={500}
        rows={2}
        autoFocus
        value={text}
        onChange={(event) => setText(event.target.value)}
      />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Select value={layer} onValueChange={(next) => next && setLayer(next)}>
          <SelectTrigger size="sm" className="w-40" aria-label="Loại">
            <SelectValue>
              {(value: Layer) => LAYERS.find((entry) => entry.value === value)?.label}
            </SelectValue>
          </SelectTrigger>
          <SelectPopup>
            {LAYERS.map(({ value, label }) => (
              <SelectItem key={value} value={value}>
                {label}
              </SelectItem>
            ))}
          </SelectPopup>
        </Select>
        <span className="flex gap-2">
          <Button size="sm" variant="ghost" onClick={onClose}>
            Bỏ
          </Button>
          <Button size="sm" type="submit" disabled={isSaving || text.trim() === ""}>
            Lưu
          </Button>
        </span>
      </div>
    </form>
  );
}

function MemoryRow({ item }: { readonly item: MemoryItem }) {
  const [isEditing, setIsEditing] = useState(false);
  if (isEditing)
    return (
      <li>
        <MemoryForm item={item} onClose={() => setIsEditing(false)} />
      </li>
    );
  return (
    <li className="flex items-start gap-2 rounded-xl border bg-card p-3">
      <div className="min-w-0 flex-1">
        <p className="wrap-anywhere">{item.text}</p>
        <p className="wrap-anywhere text-muted-foreground text-xs">
          Nguồn: {item.source}
          {item.corrected > 0 ? `. Đã sửa ${item.corrected} lần` : ""}
        </p>
      </div>
      <Button
        size="icon-sm"
        variant="ghost"
        aria-label={`Sửa: ${item.text}`}
        onClick={() => setIsEditing(true)}
      >
        <PencilIcon />
      </Button>
      <Button
        size="icon-sm"
        variant="ghost"
        aria-label={`Xóa: ${item.text}`}
        onClick={() =>
          void confirmForget(`Xóa điều này khỏi trí nhớ? ${item.text}`, () => forget(item.id))
        }
      >
        <Trash2Icon />
      </Button>
    </li>
  );
}

function MemorySection({ items }: { readonly items: ReadonlyArray<MemoryItem> }) {
  const [isAdding, setIsAdding] = useState(false);
  return (
    <Section
      title="Điều trợ lý nhớ"
      note="Trợ lý đọc phần này trước khi làm việc cho anh. Chỉ lưu trên máy này."
    >
      {items.length === 0 && !isAdding ? (
        <p className="text-muted-foreground">
          Chưa có gì. Dặn trợ lý “nhớ giúp anh…”, hoặc tự ghi ở đây.
        </p>
      ) : null}
      {LAYERS.map(({ value, label }) => {
        const own = items.filter(({ layer }) => layer === value);
        return own.length === 0 ? null : (
          <div key={value} className="grid gap-2">
            <h3 className="text-muted-foreground text-xs">{label}</h3>
            <ul className="grid gap-2">
              {own.map((item) => (
                <MemoryRow key={item.id} item={item} />
              ))}
            </ul>
          </div>
        );
      })}
      {isAdding ? (
        <MemoryForm onClose={() => setIsAdding(false)} />
      ) : (
        <Button
          size="sm"
          variant="outline"
          className="justify-self-start"
          onClick={() => setIsAdding(true)}
        >
          <PlusIcon />
          Thêm điều cần nhớ
        </Button>
      )}
    </Section>
  );
}

/** What the helper worked out by itself. It goes away when the records under it are deleted. */
function NoticedSection({ memory }: { readonly memory: Memory }) {
  const { habits, shortcuts, orders } = memory;
  const isEmpty = habits.length + shortcuts.length + orders.length === 0;
  return (
    <Section
      title="Điều trợ lý nhận ra"
      note="Tính lại từ dữ liệu quan sát và thời gian dùng máy. Xóa dữ liệu gốc thì phần này mất theo."
    >
      {isEmpty ? (
        <p className="text-muted-foreground">
          Chưa đủ dữ liệu. Nơi hay làm việc cần ít nhất 2 ngày, thao tác lặp lại cần 3 ngày.
        </p>
      ) : null}
      {orders.length > 0 ? (
        <ul className="grid gap-1">
          {orders.map(({ steps, days, times }) => (
            <li key={steps.join("|")} className="wrap-anywhere">
              {steps.join(" → ")}
              <span className="text-muted-foreground">
                , {times} lần trong {days} ngày
              </span>
            </li>
          ))}
        </ul>
      ) : null}
      {habits.length > 0 ? (
        <ul className="grid gap-1">
          {habits.map(({ place, minutes, days, busiestHour }) => (
            <li key={place} className="flex items-baseline gap-3">
              <span className="min-w-0 flex-1 truncate">{place}</span>
              <span className="shrink-0 text-muted-foreground text-xs tabular-nums">
                {lengthText(minutes)}, {days} ngày, nhiều nhất lúc {busiestHour} giờ
              </span>
            </li>
          ))}
        </ul>
      ) : null}
      {shortcuts.length > 0 ? (
        <ul className="flex flex-wrap gap-2" aria-label="Phím tắt hay dùng">
          {shortcuts.map(({ app, keys, times }) => (
            <li key={`${app}|${keys}`}>
              <Badge variant="outline">
                {keys} · {app} · {times} lần
              </Badge>
            </li>
          ))}
        </ul>
      ) : null}
    </Section>
  );
}

function MeasureSection({ measures }: { readonly measures: Measures }) {
  const kinds = Object.entries(measures.kinds);
  const { items, corrected, correctedAgain } = measures.memory;
  return (
    <Section
      title={`Số đo ${MEASURED_DAYS} ngày qua`}
      note="Chỉ tính việc trợ lý đã làm trên máy này."
    >
      {kinds.length === 0 ? (
        <p className="text-muted-foreground">
          Chưa có việc nào được ghi. Nhờ trợ lý mở một app là có số đầu tiên.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-120 text-left tabular-nums">
            <thead className="text-muted-foreground text-xs">
              <tr>
                {[
                  "Việc",
                  "Số lần",
                  "Thành công",
                  "Thường mất",
                  "Lúc chậm",
                  "Chờ trước khi làm",
                ].map((label) => (
                  <th key={label} scope="col" className="py-1 pr-3 font-normal">
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {kinds.map(([kind, speed]) => (
                <tr key={kind}>
                  <th scope="row" className="py-1 pr-3 font-medium">
                    {kindText(kind)}
                  </th>
                  <td className="pr-3">{speed.count}</td>
                  <td className="pr-3">{Math.round(speed.successRate * 100)}%</td>
                  <td className="pr-3">{durationText(speed.medianMs)}</td>
                  <td className="pr-3">{durationText(speed.p95Ms)}</td>
                  <td>
                    {speed.medianWaitedMs === undefined
                      ? "Chưa đo"
                      : durationText(speed.medianWaitedMs)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {items > 0 ? (
        <p className="text-muted-foreground text-xs">
          Trong {items} điều đang nhớ, {corrected} điều anh đã sửa, {correctedAgain} điều phải sửa
          hơn một lần.
        </p>
      ) : null}
    </Section>
  );
}

/** Sentences done at once, without the assistant. The newest is first. */
function LessonSection() {
  const lessons = useLessons();
  return (
    <Section
      title={`Câu đã quen (${lessons.length})`}
      note="Trợ lý tự nhớ sau lần đầu làm xong, lần sau làm luôn. Nói “quên câu đó đi” ngay sau khi nó làm sai, hoặc xóa ở đây. Chỉ lưu trên máy này."
    >
      {lessons.length === 0 ? (
        <p className="text-muted-foreground">Chưa có câu nào. Cứ nói tự nhiên, trợ lý tự nhớ.</p>
      ) : (
        <ul className="grid max-h-96 gap-1 overflow-y-auto">
          {lessons.toReversed().map(({ said, command }) => (
            <li key={said} className="flex items-center gap-2">
              <p className="min-w-0 flex-1 break-words">
                “{said}” <span className="text-muted-foreground">→ {command}</span>
              </p>
              <Button
                size="icon-sm"
                variant="ghost"
                aria-label={`Quên câu: ${said}`}
                onClick={() => forgetLesson(said)}
              >
                <Trash2Icon />
              </Button>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

/** Everything the assistant keeps about him, to read, correct and delete. */
export function MemoryTab() {
  const memory = useMemory((state) => state.memory);
  const watching = useMemory((state) => state.watching);
  const measures = useMemory((state) => state.measures);
  const hasFailed = useMemory((state) => state.hasFailed);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- polls the helper app on this Mac, which has no way to push
  useEffect(() => {
    void refreshMemory();
    const timer = window.setInterval(() => void refreshMemory(), REFRESH_MS);
    return () => window.clearInterval(timer);
  }, []);

  if (hasFailed && memory === null)
    return (
      <PageEmptyState
        icon={<BrainIcon />}
        title="Chưa đọc được trí nhớ"
        description="T3 Companion trên máy này chưa trả lời, hoặc là bản cũ chưa có phần trí nhớ."
      >
        <Button size="sm" variant="outline" onClick={() => void refreshMemory()}>
          Thử lại
        </Button>
      </PageEmptyState>
    );
  if (memory === null || watching === null || measures === null)
    return <p className="text-muted-foreground text-sm">Đang đọc…</p>;
  return (
    <div className="grid grid-cols-1 gap-5 text-sm">
      {hasFailed ? (
        <p role="status" className="rounded-xl border bg-card p-3">
          T3 Companion vừa ngừng trả lời. Phần dưới là lần đọc gần nhất.
        </p>
      ) : null}
      <MemorySection items={memory.items} />
      <LessonSection />
      <SkillSection skills={memory.skills} suggestions={memory.suggestions} />
      <NoticedSection memory={memory} />
      <WatchSection watching={watching} />
      <MeasureSection measures={measures} />
    </div>
  );
}
