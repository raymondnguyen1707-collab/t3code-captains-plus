import type { PhoneDay } from "@t3tools/shared/phoneHabits";
import { requireOptionalNativeModule } from "expo";

export type ScreenTimeStatus = "ready" | "ask" | "denied" | "unsupported";
interface NativeScreenTime {
  status(): Promise<ScreenTimeStatus>;
  requestAccess(): Promise<ScreenTimeStatus>;
  readDay(from: number, to: number): Promise<Omit<PhoneDay, "day" | "updatedAt"> | null>;
}

/** Missing on Android and in builds without the module. */
const native = requireOptionalNativeModule<NativeScreenTime>("CaptainsScreenTime");

export const readScreenTimeStatus = async (): Promise<ScreenTimeStatus> =>
  native ? native.status() : "unsupported";
export const askForScreenTime = async (): Promise<ScreenTimeStatus> =>
  native ? native.requestAccess() : "unsupported";

/** One local day, or null when iOS keeps nothing for it. */
export async function readPhoneDay(day: string): Promise<PhoneDay | null> {
  const [year, month, date] = day.split("-").map(Number);
  const from = new Date(year!, month! - 1, date!);
  const to = new Date(year!, month! - 1, date! + 1);
  const read = await native?.readDay(from.getTime(), to.getTime());
  return read ? { ...read, day, updatedAt: new Date().toISOString() } : null;
}
