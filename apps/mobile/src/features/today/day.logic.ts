/* oxlint-disable t3code/no-untranslated-copy -- This belongs to a personal fork and is Vietnamese by design. */
import { clockText, type Entry, type Reminder } from "@t3tools/shared/dayPlan";

const EVENING = 17 * 60;
/** The one thing the screen says first: the time left in this block, or how the day stands. */
export function headlineOf(input: {
  readonly now: Entry | null;
  readonly next: Entry | null;
  readonly minute: number;
  readonly done: number;
  readonly total: number;
  /** False until the Mac has said what the day holds. */
  readonly isKnown: boolean;
}): { readonly number: string | null; readonly title: string; readonly detail: string } {
  const { now, next, minute, done, total } = input;
  const after = next ? `Tiếp theo: ${next.title}, ${clockText(next.from)}` : "";
  if (now) {
    const left = now.to - minute;
    return {
      number: `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`,
      title: `${now.title} đến ${clockText(now.to)}`,
      detail: after,
    };
  }
  if (!input.isKnown) return { number: null, title: "Chưa lấy được lịch hôm nay.", detail: "" };
  if (!next && minute >= EVENING)
    return {
      number: null,
      title: "Hôm nay xong rồi.",
      detail: total === 0 ? "" : `Anh đã xong ${done} trên ${total} việc.`,
    };
  return {
    number: null,
    title: next ? "Đang ngoài khung giờ." : "Hôm nay không có lịch.",
    detail: after,
  };
}

/** What the screen says while the Mac is away. `savedAt` is null when nothing was saved. */
export function awayText(savedAt: Date | null, now: Date): string {
  if (savedAt === null) return "Các nhắc việc đã đặt trên iPhone vẫn chạy ạ.";
  if (savedAt.toDateString() !== now.toDateString())
    return `Đây là lịch em lưu ngày ${savedAt.getDate()}/${savedAt.getMonth() + 1}. Kế hoạch hôm nay em chưa nhận được ạ.`;
  const time = clockText(savedAt.getHours() * 60 + savedAt.getMinutes());
  return `Đây là bản em lưu lúc ${time}. Anh vẫn đánh dấu việc xong được, em gửi khi nối lại ạ.`;
}

/** Names of the reminders iOS holds. One put off by hand has its own, so a new plan leaves it alone. */
export const PLANNED = "captains:";
export const PUT_OFF = "captains-later:";
const PUT_OFF_MS = 10 * 60_000;
/** The same reminder ten minutes from now, or null when it is not one of ours. */
export function putOffOf(reminder: Omit<Reminder, "at">, now: Date): Reminder | null {
  const prefix = [PLANNED, PUT_OFF].find((one) => reminder.id.startsWith(one));
  return prefix === undefined
    ? null
    : {
        ...reminder,
        id: `${PUT_OFF}${reminder.id.slice(prefix.length)}`,
        at: new Date(now.getTime() + PUT_OFF_MS),
      };
}
