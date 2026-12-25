import { RegistryContext, useAtomValue } from "@effect/atom-react";
import type { EnvironmentId } from "@t3tools/contracts";
import { entriesOf, remindersOf } from "@t3tools/shared/dayPlan";
import {
  type AppKind,
  changesOf,
  type HabitAnswer,
  type PhoneDay,
  questionOf,
} from "@t3tools/shared/phoneHabits";
import { Atom } from "effect/reactivity";
import { use, useEffect, useEffectEvent, useState } from "react";
import { AppState } from "react-native";

import { environmentCatalog } from "../../connection/catalog";
import { useServerConfigs } from "../../state/entities";
import { connectedEnvironmentIdsAtom } from "../../state/presentation";
import { projectEnvironment } from "../../state/projects";
import { useAtomCommand } from "../../state/use-atom-command";
import {
  type DayFiles,
  dayFilesAtom,
  dayKeyOf,
  dayNameOf,
  daysBefore,
  HISTORY_DAYS,
} from "./dayFiles";
import { areRemindersOn, scheduleReminders } from "./reminders";
import { savedDay, savedDayAtom } from "./savedDay";
import { dayToShow, doneWith, isComplete, withDay, withTick } from "./savedDay.logic";
import {
  askForScreenTime,
  readPhoneDay,
  readScreenTimeStatus,
  type ScreenTimeStatus,
} from "./screenTime";

const FILES_REFRESH_MS = 15_000;
const CLOCK_MS = 30_000;
/** Today's use changes all the time; the Mac does not need every minute of it. */
const PHONE_WRITE_MS = 10 * 60_000;

/** The Mac that holds the day: the first connected one with an assistant, or else the first. */
const dayAtom = Atom.family((key: string) => {
  const [day = "", ...environments] = key.split("\n");
  return Atom.make((get): DayFiles | null => {
    const all = environments.flatMap(
      (environment) => get(dayFilesAtom(dayKeyOf(environment as EnvironmentId, day))) ?? [],
    );
    return all.find(({ assistantThreadId }) => assistantThreadId !== null) ?? all[0] ?? null;
  });
});

export const minuteOf = (date: Date) => date.getHours() * 60 + date.getMinutes();

/** A tick on its way needs no word. One that waits longer than this does. */
const SLOW_MS = 20_000;

/** Today from the Mac's files, kept fresh while the screen is open. Without the Mac, from the saved copy. */
export function useToday(isOpen: boolean) {
  const [now, setNow] = useState(() => new Date());
  const day = dayNameOf(now);
  const environments = [...useServerConfigs().keys()];
  const live = useAtomValue(dayAtom([day, ...environments].join("\n")));
  const saved = useAtomValue(savedDayAtom);
  const connected = useAtomValue(connectedEnvironmentIdsAtom);
  const { entries: paired } = useAtomValue(environmentCatalog.catalogValueAtom);
  // A Mac he removed from the app takes its saved day along.
  const kept = saved.day !== null && paired.has(saved.day.environmentId) ? saved.day : null;
  const files = dayToShow(live, kept, day);
  const isConnected = files !== null && connected.includes(files.environmentId);
  const ticks = saved.ticks.filter(({ environmentId }) => environmentId === files?.environmentId);
  const registry = use(RegistryContext);
  const refreshFiles = () => {
    for (const file of files?.files ?? []) registry.refresh(file);
  };
  const write = useAtomCommand(projectEnvironment.writeFile, { reportFailure: false });
  const send = useEffectEvent(() => void savedDay.send(connected).catch(() => undefined));
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- ticks wait on the phone until a Mac is there to take them
  useEffect(() => {
    if (connected.length > 0) send();
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- a new tick or a Mac that came back is the reason to send
  }, [connected, saved.ticks]);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- reads the phone's own file once
  useEffect(() => {
    void savedDay.load().catch(() => undefined);
  }, []);
  const keep = useEffectEvent((fresh: DayFiles) =>
    savedDay.change((before) => withDay(before, fresh, day, Date.now())),
  );
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- copies the Mac's day to the phone for when the Mac is away
  useEffect(() => {
    if (isConnected && live !== null && isComplete(live)) void keep(live).catch(() => undefined);
  }, [isConnected, live]);

  const tick = useEffectEvent(() => setNow(new Date()));
  const reload = useEffectEvent(() => {
    refreshFiles();
    // A tick the Mac did not take a moment ago gets another try.
    if (connected.length > 0 && saved.ticks.length > 0) send();
  });
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- the server does not push file changes, so an open screen asks again
  useEffect(() => {
    if (!isOpen) return;
    const again = () => {
      tick();
      reload();
    };
    again();
    const clock = setInterval(tick, CLOCK_MS);
    const files = setInterval(reload, FILES_REFRESH_MS);
    const active = AppState.addEventListener("change", (state) => {
      if (state === "active") again();
    });
    return () => {
      clearInterval(clock);
      clearInterval(files);
      active.remove();
    };
  }, [isOpen]);

  const save = async (relativePath: string, value: unknown): Promise<boolean> => {
    if (files === null || !isConnected) return false;
    const result = await write({
      environmentId: files.environmentId,
      input: { cwd: files.cwd, relativePath, contents: `${JSON.stringify(value, null, 2)}\n` },
    });
    return result._tag === "Success";
  };

  const done = doneWith(
    files?.done ?? [],
    ticks.filter((one) => one.day === day),
  );
  const undone = (files?.plan?.priorities ?? []).filter(({ id }) => !done.includes(id));
  const markDone = (id: string, isDone: boolean) => {
    if (files === null) return;
    const { environmentId, cwd } = files;
    void savedDay
      .change((before) => withTick(before, { environmentId, cwd, day, id, isDone, at: Date.now() }))
      .catch(() => undefined);
  };

  const phone = usePhoneUse(
    files,
    day,
    isOpen,
    isConnected,
    isConnected && (live === null || !isComplete(live)),
    save,
    refreshFiles,
  );

  const routine = files?.routine ?? [];
  const reminderKey = JSON.stringify([day, routine, undone.map(({ title }) => title)]);
  const renewReminders = useEffectEvent(async () => {
    if (routine.length > 0 && (await areRemindersOn()))
      await scheduleReminders(
        remindersOf(
          new Date(),
          routine,
          undone.map(({ title }) => title),
        ),
      );
  });
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- iOS keeps the reminders, which must follow the plan
  useEffect(() => {
    void renewReminders().catch(() => undefined);
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- the key changes with the plan, the lists with every file refresh
  }, [reminderKey]);

  return {
    now,
    day,
    files,
    done,
    undone,
    /** Set while the Mac is away: when the shown day was last the same as on the Mac. */
    savedAt: isConnected || kept === null ? null : new Date(kept.savedAt),
    /** Ticks the Mac does not have yet, without those that are on their way. */
    waiting: ticks.filter(({ at }) => !isConnected || now.getTime() - at > SLOW_MS).length,
    markDone,
    refresh: refreshFiles,
    entries: entriesOf(now, routine, files?.meetings ?? []),
    phone,
    turnOnReminders: () =>
      scheduleReminders(
        remindersOf(
          new Date(),
          routine,
          undone.map(({ title }) => title),
        ),
      ),
  };
}
export type Today = ReturnType<typeof useToday>;

/** Reads this phone's Screen Time, hands it to the Mac, and compares it with his usual days. */
function usePhoneUse(
  files: DayFiles | null,
  day: string,
  isOpen: boolean,
  isConnected: boolean,
  isLoading: boolean,
  save: (path: string, value: unknown) => Promise<boolean>,
  refresh: () => void,
) {
  const [status, setStatus] = useState<ScreenTimeStatus | null>(null);
  const [own, setOwn] = useState<ReadonlyArray<PhoneDay>>([]);
  const answers = files?.answers ?? [];
  const isReady = status === "ready" && files !== null && !files.isLoading && !isLoading;

  const sync = useEffectEvent(async (day: string) => {
    if (files === null) return;
    const known = new Map(files.phoneDays.map((phoneDay) => [phoneDay.day, phoneDay]));
    const read: Array<PhoneDay> = [];
    for (const name of daysBefore(day, HISTORY_DAYS)) {
      const kept = known.get(name);
      // A day that was written after it ended does not change any more.
      if (kept && name !== day && dayNameOf(new Date(kept.updatedAt)) > name) continue;
      const phoneDay = await readPhoneDay(name);
      if (phoneDay === null) continue;
      read.push(phoneDay);
      const age = kept ? Date.now() - Date.parse(kept.updatedAt) : Infinity;
      if (isConnected && (name !== day || age > PHONE_WRITE_MS))
        await save(`phone/${name}.json`, phoneDay);
    }
    setOwn(read);
  });
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- asks iOS for the state of its permission
  useEffect(() => {
    if (isOpen) void readScreenTimeStatus().then(setStatus, () => setStatus("unsupported"));
  }, [isOpen]);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- copies iOS data to the Mac when the screen opens, the day turns or the Mac comes back
  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect -- the days come from iOS, after its answer
    if (isReady && isOpen) void sync(day).catch(() => undefined);
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- a Mac that came back still needs the days read meanwhile
  }, [isReady, isConnected, isOpen, day]);

  const days = [
    ...own,
    ...(files?.phoneDays ?? []).filter(({ day: name }) => !own.some((mine) => mine.day === name)),
  ];
  const focusSpans = (name: string) => {
    const [year, month, date] = name.split("-").map(Number);
    return entriesOf(new Date(year!, month! - 1, date!), files?.routine ?? [], []).filter(
      ({ kind }) => kind === "focus",
    );
  };
  const changes = changesOf(days, day, focusSpans);
  return {
    status,
    days,
    changes,
    answers,
    question: questionOf(changes, answers, day),
    ask: () => askForScreenTime().then(setStatus),
    answer: async (app: string, kind: AppKind, note: string) => {
      const next: ReadonlyArray<HabitAnswer> = [...answers, { day, app, kind, note }];
      const isSaved = await save("phone/answers.json", next);
      refresh();
      return isSaved;
    },
  };
}
