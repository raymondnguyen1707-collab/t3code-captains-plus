import { EnvironmentId } from "@t3tools/contracts";
import { expect, it } from "vite-plus/test";

import { makeSavedBrainStore, type SavedBrain } from "./savedBrainStore";

const environmentId = EnvironmentId.make("mac");
const brain = (text: string, savedAt = 1): SavedBrain => ({ environmentId, savedAt, text });

function world(file: string | null = null) {
  const phone = { file, isLocked: false, isFull: false, writes: 0 };
  /** The app as it starts: its memory is empty, the phone's file may not be. */
  const start = () => {
    let saved: SavedBrain | null | undefined;
    const store = makeSavedBrainStore({
      memory: {
        get: () => saved,
        set: (next) => {
          saved = next;
        },
      },
      phone: {
        read: async () => {
          if (phone.isLocked) throw new Error("locked");
          return phone.file;
        },
        write: async (text) => {
          if (phone.isFull) throw new Error("full");
          phone.writes += 1;
          phone.file = text;
        },
      },
    });
    return { ...store, shown: () => saved };
  };
  return { phone, start };
}

it("shows the last Brain after a restart, as the Mac wrote it", async () => {
  const { start } = world();
  await start().keep(brain('{"notes":[["a.md","Dòng\\nhai"]]}\n', 5));
  const app = start();
  expect(app.shown()).toBeUndefined();
  await app.load();
  expect(app.shown()).toEqual(brain('{"notes":[["a.md","Dòng\\nhai"]]}\n', 5));
});

it("writes a Brain once, and again when it or its Mac changed", async () => {
  const { phone, start } = world();
  await start().keep(brain("one", 1));
  const app = start();
  await app.keep(brain("one", 2));
  expect([phone.writes, app.shown()?.savedAt]).toEqual([1, 1]);
  await Promise.all([app.keep(brain("two", 3)), app.keep(brain("three", 4))]);
  expect([phone.writes, phone.file]).toEqual([3, "mac\n4\nthree"]);
  await app.keep({ ...brain("three", 5), environmentId: EnvironmentId.make("other") });
  expect(phone.file).toBe("other\n5\nthree");
});

it("tries again after the phone could not read or write", async () => {
  const { phone, start } = world("mac\n1\none");
  const app = start();
  phone.isLocked = true;
  await app.load();
  expect(app.shown()).toBeNull();
  phone.isLocked = false;
  await app.load();
  expect(app.shown()?.text).toBe("one");
  phone.isFull = true;
  await app.keep(brain("two", 2));
  expect(app.shown()?.text).toBe("one");
  phone.isFull = false;
  await app.keep(brain("two", 3));
  expect(phone.file).toBe("mac\n3\ntwo");
});

it("takes a file it does not know for no copy", async () => {
  const app = world("{}").start();
  await app.load();
  expect(app.shown()).toBeNull();
});
