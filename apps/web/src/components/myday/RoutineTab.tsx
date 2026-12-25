/* oxlint-disable t3code/no-untranslated-copy -- This belongs to a personal fork and is Vietnamese by design. */
import { PlusIcon, Trash2Icon } from "lucide-react";
import { useState } from "react";

import { randomUUID } from "~/lib/utils";
import type { Block, BlockKind } from "../companion/companion";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from "../ui/select";
import { ToggleGroup, ToggleGroupItem } from "../ui/toggle-group";
import { type BlockProblem, problemOf } from "./myday.logic";
import { changeRoutine, useMyDay } from "./mydayStore";
import { showSaveError } from "./TodayTab";

const DAYS = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];
const KINDS: ReadonlyArray<{ readonly value: BlockKind; readonly label: string }> = [
  { value: "plan", label: "Kế hoạch" },
  { value: "learn", label: "Học" },
  { value: "focus", label: "Tập trung" },
  { value: "work", label: "Công việc" },
  { value: "break", label: "Nghỉ" },
  { value: "review", label: "Tổng kết" },
  { value: "personal", label: "Cá nhân" },
];
const PROBLEMS: Readonly<Record<BlockProblem, string>> = {
  title: "Cần có tên.",
  time: "Giờ kết thúc phải sau giờ bắt đầu.",
  days: "Chọn ít nhất một ngày.",
};

function BlockRow(props: {
  readonly block: Block;
  readonly onChange: (next: Block) => void;
  readonly onRemove: () => void;
}) {
  const { block, onChange } = props;
  const problem = problemOf(block);
  return (
    <li className="grid gap-2 rounded-xl border bg-card p-3">
      <div className="flex flex-wrap items-center gap-2">
        <Input
          aria-label="Tên"
          className="min-w-40 flex-1"
          value={block.title}
          onChange={(event) => onChange({ ...block, title: event.target.value })}
        />
        <Input
          aria-label="Bắt đầu"
          type="time"
          className="w-28"
          value={block.start}
          onChange={(event) => onChange({ ...block, start: event.target.value })}
        />
        <Input
          aria-label="Kết thúc"
          type="time"
          className="w-28"
          value={block.end}
          onChange={(event) => onChange({ ...block, end: event.target.value })}
        />
        <Button
          size="icon-sm"
          variant="ghost"
          aria-label={`Xóa ${block.title}`}
          onClick={props.onRemove}
        >
          <Trash2Icon />
        </Button>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <ToggleGroup
          multiple
          aria-label="Ngày trong tuần"
          value={block.days.map(String)}
          onValueChange={(days) => onChange({ ...block, days: days.map(Number).toSorted() })}
        >
          {DAYS.map((label, index) => (
            <ToggleGroupItem key={label} value={String(index + 1)}>
              {label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <Select value={block.kind} onValueChange={(kind) => kind && onChange({ ...block, kind })}>
          <SelectTrigger size="sm" className="w-36" aria-label="Loại">
            <SelectValue>
              {(value: BlockKind) => KINDS.find((kind) => kind.value === value)?.label}
            </SelectValue>
          </SelectTrigger>
          <SelectPopup>
            {KINDS.map(({ value, label }) => (
              <SelectItem key={value} value={value}>
                {label}
              </SelectItem>
            ))}
          </SelectPopup>
        </Select>
      </div>
      {problem ? <p className="text-destructive-foreground text-xs">{PROBLEMS[problem]}</p> : null}
    </li>
  );
}

/** Edits the weekly blocks. The reminder follows them, so lunch and evenings stay quiet. */
export function RoutineTab() {
  const saved = useMyDay((state) => state.routine);
  const [draft, setDraft] = useState<ReadonlyArray<Block> | null>(null);
  const blocks = draft ?? saved;
  const replace = (index: number, next: Block) => setDraft(blocks.with(index, next));
  const save = () =>
    void changeRoutine(
      blocks.toSorted((left, right) => left.start.localeCompare(right.start)),
    ).then(() => setDraft(null), showSaveError);
  return (
    <div className="grid gap-3">
      <p className="text-muted-foreground text-sm">
        Khung giờ làm theo giờ anh đưa. Cách chia bên trong là đề xuất, anh sửa thoải mái. Nhắc sao
        nhãng chỉ chạy trong các khung không phải Nghỉ hoặc Cá nhân.
      </p>
      <ol className="grid gap-2">
        {blocks.map((block, index) => (
          <BlockRow
            key={block.id}
            block={block}
            onChange={(next) => replace(index, next)}
            onRemove={() => setDraft(blocks.toSpliced(index, 1))}
          />
        ))}
      </ol>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button
          variant="outline"
          onClick={() =>
            setDraft([
              ...blocks,
              {
                id: randomUUID(),
                title: "",
                kind: "personal",
                days: [1, 2, 3, 4, 5],
                start: "18:00",
                end: "18:30",
              },
            ])
          }
        >
          <PlusIcon />
          Thêm khung giờ
        </Button>
        <span className="flex gap-2">
          <Button variant="ghost" disabled={draft === null} onClick={() => setDraft(null)}>
            Bỏ thay đổi
          </Button>
          <Button disabled={draft === null || blocks.some(problemOf)} onClick={save}>
            Lưu lịch
          </Button>
        </span>
      </div>
    </div>
  );
}
