/* oxlint-disable t3code/no-untranslated-copy -- This belongs to a personal fork and is Vietnamese by design. */
import type { Reminder } from "@t3tools/shared/dayPlan";
import * as Notifications from "expo-notifications";

import { PLANNED, PUT_OFF, putOffOf } from "./day.logic";

const CATEGORY = "captains-block";
const LATER_ACTION = "later";
const kept = async (prefix: string = PLANNED) =>
  (await Notifications.getAllScheduledNotificationsAsync())
    .map(({ identifier }) => identifier)
    .filter((id) => id.startsWith(prefix));

/** iOS itself remembers whether reminders are on: they are what it has scheduled. */
export const areRemindersOn = async () => (await kept()).length > 0;

const cancel = async (ids: ReadonlyArray<string>) => {
  for (const id of ids) await Notifications.cancelScheduledNotificationAsync(id);
};
export const stopReminders = async () => cancel([...(await kept()), ...(await kept(PUT_OFF))]);

const schedule = ({ id, at, title, body }: Reminder) =>
  Notifications.scheduleNotificationAsync({
    identifier: id,
    content: { title, body, sound: "default", categoryIdentifier: CATEGORY },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at },
  });

/** Replaces the coming days' reminders. They go off without the network and without the Mac. */
export async function scheduleReminders(reminders: ReadonlyArray<Reminder>): Promise<void> {
  await cancel(await kept());
  for (const reminder of reminders) await schedule(reminder);
}

/** Gives reminders a button on the lock screen that works without opening the app. */
export function installReminderActions(): () => void {
  const answer = ({ actionIdentifier, notification }: Notifications.NotificationResponse) => {
    if (actionIdentifier !== LATER_ACTION) return;
    const { identifier, content } = notification.request;
    const reminder = putOffOf(
      { id: identifier, title: content.title ?? "", body: content.body ?? "" },
      new Date(),
    );
    if (reminder) void schedule(reminder).catch(() => undefined);
  };
  const subscription = Notifications.addNotificationResponseReceivedListener(answer);
  void Notifications.setNotificationCategoryAsync(CATEGORY, [
    {
      identifier: LATER_ACTION,
      buttonTitle: "Lùi 10 phút",
      options: { opensAppToForeground: false },
    },
  ]).catch(() => undefined);
  return () => subscription.remove();
}

/** False when he said no to notifications. */
export async function mayNotify(): Promise<boolean> {
  if ((await Notifications.getPermissionsAsync()).granted) return true;
  return (await Notifications.requestPermissionsAsync()).granted;
}
