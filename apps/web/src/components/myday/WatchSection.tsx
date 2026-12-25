/* oxlint-disable t3code/no-untranslated-copy -- This belongs to a personal fork and is Vietnamese by design. */
import { Trash2Icon, XIcon } from "lucide-react";

import {
  askWatchingPermission,
  changeWatching,
  forgetRecords,
  type RecordKind,
  type WatchChoice,
  type Watching,
} from "../companion/memory";
import { pauseActivity } from "../companion/companion";
import { Button } from "../ui/button";
import { Checkbox } from "../ui/checkbox";
import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from "../ui/select";
import { Switch } from "../ui/switch";
import { ToggleGroup, ToggleGroupItem } from "../ui/toggle-group";
import { confirmForget, Section } from "./MemorySection";
import { addableApps, kindText, nameOfApp, recordText } from "./memory.logic";
import { askHim, change, showRecords, useMemory } from "./memoryStore";

const KINDS = [
  { key: "titles", label: "Tiêu đề cửa sổ" },
  { key: "keys", label: "Phím tắt" },
  { key: "clicks", label: "Tên nút đã bấm" },
] as const;
const RECORDS = [
  { value: "seen", label: "Đã quan sát" },
  { value: "actions", label: "Trợ lý đã làm" },
] as const satisfies ReadonlyArray<{ readonly value: RecordKind; readonly label: string }>;
/** The helper sends no more of one day. */
const SHOWN_LINES = 200;
const shortDate = new Intl.DateTimeFormat("vi-VN", { day: "numeric", month: "numeric" });
const clock = new Intl.DateTimeFormat("vi-VN", { hour: "2-digit", minute: "2-digit" });
const dayText = (day: string) => shortDate.format(new Date(`${day}T12:00:00`));

/** The lines behind everything the assistant worked out, a day at a time. */
function RecordList() {
  const records = useMemory((state) => state.records);
  const kind = useMemory((state) => state.recordKind);
  const show = (next: RecordKind, day?: string) => void change(() => showRecords(next, day));
  const label = RECORDS.find(({ value }) => value === kind)!.label.toLowerCase();
  const total = records?.days.find(({ day }) => day === records.day)?.count ?? 0;
  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <ToggleGroup
          aria-label="Loại dữ liệu"
          value={[kind]}
          onValueChange={([value]) => value && show(value as RecordKind)}
        >
          {RECORDS.map(({ value, label: name }) => (
            <ToggleGroupItem key={value} value={value}>
              {name}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        {records && records.days.length > 0 ? (
          <Select value={records.day} onValueChange={(day) => day && show(kind, day)}>
            <SelectTrigger size="sm" className="w-52" aria-label="Ngày">
              <SelectValue>{(day: string) => `Ngày ${dayText(day)}, ${total} dòng`}</SelectValue>
            </SelectTrigger>
            <SelectPopup>
              {records.days.map(({ day, count }) => (
                <SelectItem key={day} value={day}>
                  Ngày {dayText(day)}, {count} dòng
                </SelectItem>
              ))}
            </SelectPopup>
          </Select>
        ) : null}
      </div>
      {records === null ? (
        <p className="text-muted-foreground">Đang đọc…</p>
      ) : records.items.length === 0 ? (
        <p className="text-muted-foreground">Chưa có dòng nào.</p>
      ) : (
        <>
          <ul className="max-h-72 overflow-y-auto rounded-xl border bg-card">
            {records.items.map((item) => (
              <li
                key={item.id}
                className="flex items-center gap-3 border-b px-3 py-1 last:border-b-0"
              >
                <span className="shrink-0 text-muted-foreground text-xs tabular-nums">
                  {clock.format(new Date(item.at))}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="wrap-anywhere">{recordText(item)}</span>
                  <span className="block truncate text-muted-foreground text-xs">
                    {kindText(item.kind)}
                    {item.app ? ` · ${item.app}` : ""}
                    {item.isDone === false ? " · chưa làm được" : ""}
                  </span>
                </span>
                <Button
                  size="icon-xs"
                  variant="ghost"
                  aria-label={`Xóa dòng ${recordText(item)}`}
                  onClick={() =>
                    void change(() => forgetRecords(kind, { day: records.day, id: item.id }))
                  }
                >
                  <Trash2Icon />
                </Button>
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap items-center gap-2">
            {total > SHOWN_LINES ? (
              <p className="flex-1 text-muted-foreground text-xs">
                Đang xem {SHOWN_LINES} dòng mới nhất trong {total} dòng.
              </p>
            ) : null}
            <Button
              size="xs"
              variant="ghost"
              onClick={() =>
                void confirmForget(
                  `Xóa mọi dòng “${label}” của ngày ${dayText(records.day)}? Không lấy lại được.`,
                  () => forgetRecords(kind, { day: records.day }),
                )
              }
            >
              Xóa ngày này
            </Button>
            <Button
              size="xs"
              variant="ghost"
              onClick={() =>
                void confirmForget(
                  `Xóa mọi dòng “${label}” của tất cả các ngày? Không lấy lại được.`,
                  () => forgetRecords(kind, { all: true }),
                )
              }
            >
              Xóa tất cả các ngày
            </Button>
          </div>
        </>
      )}
    </div>
  );
}

/** What the assistant may see. Less takes effect at once; more asks him on the screen. */
export function WatchSection({ watching }: { readonly watching: Watching }) {
  const isAsking = useMemory((state) => state.isAsking);
  const { apps, isPaused, isPermitted, keptDays } = watching;
  const watch = (next: Partial<WatchChoice>) =>
    void askHim(() => changeWatching({ ...watching, ...next }));
  const more = addableApps(watching);
  const isOn = apps.length > 0 && KINDS.some(({ key }) => watching[key]);
  return (
    <Section
      title="Quan sát"
      note={`Chỉ trong app anh chọn. Không ghi chữ anh gõ, không chụp màn hình, bỏ qua ô mật khẩu và trang mail, chat, ngân hàng. Tự xóa sau ${keptDays} ngày.`}
    >
      {isOn && !isPermitted ? (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border bg-card p-3">
          <p className="min-w-0 flex-1 basis-60">
            macOS chưa cho phép, nên chưa quan sát được gì. Bật T3 Companion trong Privacy &
            Security, Accessibility.
          </p>
          <Button size="sm" onClick={() => void change(askWatchingPermission)}>
            Mở hộp cấp quyền
          </Button>
        </div>
      ) : null}
      <label className="flex cursor-pointer items-center justify-between gap-3">
        <span>
          <span className="block font-medium">Ghi hoạt động</span>
          <span className="block text-muted-foreground text-xs">
            Tắt là tạm dừng cả quan sát, nhật ký việc trợ lý làm, thời gian dùng máy và nhắc sao
            nhãng.
          </span>
        </span>
        <Switch
          checked={!isPaused}
          onCheckedChange={(next) => void change(() => pauseActivity(!next))}
        />
      </label>
      <fieldset className="flex flex-wrap gap-x-5 gap-y-2" disabled={isAsking}>
        <legend className="mb-2 text-muted-foreground text-xs">Ghi những gì</legend>
        {KINDS.map(({ key, label }) => (
          <label key={key} className="flex cursor-pointer items-center gap-2">
            <Checkbox
              checked={watching[key]}
              disabled={isAsking}
              onCheckedChange={(next) => watch({ [key]: next })}
            />
            {label}
          </label>
        ))}
      </fieldset>
      <div className="grid gap-2">
        <h3 className="text-muted-foreground text-xs">Trong app nào</h3>
        <div className="flex flex-wrap items-center gap-2">
          {apps.length === 0 ? <p className="text-muted-foreground">Chưa chọn app nào.</p> : null}
          {apps.map((id) => (
            <span
              key={id}
              className="flex items-center gap-1 rounded-lg border bg-card py-0.5 pr-0.5 pl-2.5"
            >
              {nameOfApp(watching, id)}
              <Button
                size="icon-xs"
                variant="ghost"
                disabled={isAsking}
                aria-label={`Thôi quan sát ${nameOfApp(watching, id)}`}
                onClick={() => watch({ apps: apps.filter((app) => app !== id) })}
              >
                <XIcon />
              </Button>
            </span>
          ))}
          {more.length > 0 ? (
            <Select
              value={null}
              disabled={isAsking}
              onValueChange={(id: string | null) => id && watch({ apps: [...apps, id] })}
            >
              <SelectTrigger size="sm" className="w-52" aria-label="Thêm app đang mở">
                <SelectValue>{() => "Thêm app đang mở"}</SelectValue>
              </SelectTrigger>
              <SelectPopup>
                {more.map(({ id, name }) => (
                  <SelectItem key={id} value={id}>
                    {name}
                  </SelectItem>
                ))}
              </SelectPopup>
            </Select>
          ) : null}
        </div>
        <p className="text-muted-foreground text-xs">
          {isAsking
            ? "Hộp hỏi đang hiện trên màn hình. Trả lời trong 60 giây."
            : "Bớt thì có hiệu lực ngay. Thêm thì hiện hộp hỏi trên màn hình."}
        </p>
      </div>
      <RecordList />
    </Section>
  );
}
