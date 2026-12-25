import { create } from "zustand";

import {
  type Measures,
  type Memory,
  readMeasures,
  readMemory,
  readRecords,
  readWatching,
  type RecordKind,
  type Records,
  type Watching,
} from "../companion/memory";
import { stackedThreadToast, toastManager } from "../ui/toast";
import { failureText } from "./memory.logic";

export const MEASURED_DAYS = 7;

interface MemoryState {
  readonly memory: Memory | null;
  readonly watching: Watching | null;
  readonly measures: Measures | null;
  readonly records: Records | null;
  readonly recordKind: RecordKind;
  readonly hasFailed: boolean;
  /** True while a question to him is on the screen. Only one can be there. */
  readonly isAsking: boolean;
}
export const useMemory = create<MemoryState>(() => ({
  memory: null,
  watching: null,
  measures: null,
  records: null,
  recordKind: "seen",
  hasFailed: false,
  isAsking: false,
}));

export async function refreshMemory(): Promise<void> {
  const { recordKind, records } = useMemory.getState();
  try {
    const [memory, watching, measures, nextRecords] = await Promise.all([
      readMemory(),
      readWatching(),
      readMeasures(MEASURED_DAYS),
      readRecords(recordKind, records?.day),
    ]);
    useMemory.setState({ memory, watching, measures, hasFailed: false });
    // He may have chosen another day or list since.
    const now = useMemory.getState();
    if (now.recordKind === recordKind && now.records?.day === records?.day)
      useMemory.setState({ records: nextRecords });
  } catch {
    useMemory.setState({ hasFailed: true });
  }
}

/** The newest day when none is given. */
export async function showRecords(recordKind: RecordKind, day?: string): Promise<void> {
  if (useMemory.getState().recordKind !== recordKind)
    useMemory.setState({ recordKind, records: null });
  const records = await readRecords(recordKind, day);
  if (useMemory.getState().recordKind === recordKind) useMemory.setState({ records });
}

const tell = (type: "error" | "info", title: string, description: string) =>
  toastManager.add(stackedThreadToast({ type, title, description }));

/** Does one change and reads everything again. False when it failed, and he has been told why. */
export async function change(work: () => Promise<unknown>): Promise<boolean> {
  let isDone = true;
  try {
    await work();
  } catch (error) {
    isDone = false;
    tell("error", "Chưa làm được", failureText(error));
  }
  await refreshMemory();
  return isDone;
}

/** A change that he has to allow in the window the helper opens. */
export async function askHim(work: () => Promise<boolean>): Promise<void> {
  if (useMemory.getState().isAsking) return;
  useMemory.setState({ isAsking: true });
  try {
    await change(async () => {
      if (!(await work()))
        tell("info", "Chưa đổi gì", "Anh chọn Không, hoặc hộp hỏi đã đóng sau 60 giây.");
    });
  } finally {
    useMemory.setState({ isAsking: false });
  }
}
