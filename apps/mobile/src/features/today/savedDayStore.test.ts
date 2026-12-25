import { EnvironmentId } from "@t3tools/contracts";
import { expect, it } from "vite-plus/test";

import { NOTHING_SAVED, type Tick, withTick } from "./savedDay.logic";
import { makeSavedDayStore } from "./savedDayStore";

const id = EnvironmentId.make("mac");
const TODAY = "2026-12-25";
const tick = (task: string, isDone = true, day = TODAY): Tick => ({
  environmentId: id,
  cwd: "/c",
  day,
  id: task,
  isDone,
  at: 1,
});

function world() {
  const phone = { text: null as string | null, isLocked: false };
  const mac = {
    done: {} as Record<string, ReadonlyArray<string>>,
    isAway: false,
    refusesWrites: false,
    onWrite: () => {},
  };
  /** The app as it starts: its memory is empty, the phone's file may not be. */
  const start = () => {
    let saved = NOTHING_SAVED;
    const store = makeSavedDayStore({
      memory: {
        get: () => saved,
        set: (next) => {
          saved = next;
        },
      },
      phone: {
        read: async () => {
          if (phone.isLocked) throw new Error("locked");
          return phone.text;
        },
        write: async (text) => {
          phone.text = text;
        },
      },
      mac: {
        readDone: async ({ day }) => (mac.isAway ? null : (mac.done[day] ?? [])),
        writeDone: async ({ day }, done) => {
          if (mac.refusesWrites) return false;
          mac.done[day] = done;
          mac.onWrite();
          return true;
        },
      },
    });
    return {
      ...store,
      add: (one: Tick) => store.change((before) => withTick(before, one)),
      waiting: () => saved.ticks.map((one) => one.id),
    };
  };
  return { phone, mac, start };
}

it("keeps ticks through a restart and sends each to its own day, next to the Mac's own", async () => {
  const { phone, mac, start } = world();
  mac.done[TODAY] = ["3", "1"];
  const before = start();
  await before.add(tick("2"));
  await before.add(tick("1", false));
  await before.add(tick("9", true, "2026-12-24"));

  const after = start();
  await after.send([]);
  expect(after.waiting()).toEqual(["2", "1", "9"]);
  await after.send([id]);
  expect(mac.done).toEqual({ [TODAY]: ["3", "2"], "2026-12-24": ["9"] });
  expect(after.waiting()).toEqual([]);
  expect(JSON.parse(phone.text!).ticks).toEqual([]);
});

it("holds on to a tick the Mac did not take", async () => {
  const { mac, start } = world();
  const app = start();
  await app.add(tick("1"));
  mac.isAway = true;
  await app.send([id]);
  Object.assign(mac, { isAway: false, refusesWrites: true });
  await app.send([id]);
  expect(app.waiting()).toEqual(["1"]);
  mac.refusesWrites = false;
  await app.send([id]);
  expect(mac.done[TODAY]).toEqual(["1"]);
  expect(app.waiting()).toEqual([]);
});

it("sends a change of mind made while the first tick was on its way", async () => {
  const { mac, start } = world();
  const app = start();
  await app.add(tick("1"));
  mac.onWrite = () => {
    mac.onWrite = () => {};
    void app.add(tick("1", false));
  };
  await app.send([id]);
  expect(mac.done[TODAY]).toEqual([]);
  expect(app.waiting()).toEqual([]);
});

it("writes nothing over a file it could not read", async () => {
  const { phone, start } = world();
  await start().add(tick("1"));
  const { text } = phone;
  phone.isLocked = true;
  const app = start();
  await expect(app.add(tick("2"))).rejects.toThrow("locked");
  expect(phone.text).toBe(text);
  phone.isLocked = false;
  await app.add(tick("2"));
  expect(app.waiting()).toEqual(["1", "2"]);
});
