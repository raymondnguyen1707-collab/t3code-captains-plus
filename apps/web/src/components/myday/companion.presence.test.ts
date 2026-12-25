import { afterEach, expect, it, vi } from "vite-plus/test";

import { refreshMyDay, useMyDay } from "./mydayStore";

afterEach(() => vi.unstubAllGlobals());

it("shows nothing that needs the helper until it has answered, then keeps it", async () => {
  vi.stubGlobal("fetch", () => Promise.reject(new TypeError("refused")));
  await refreshMyDay();
  expect(useMyDay.getState()).toMatchObject({ hasCompanion: false, isOffline: true });

  vi.stubGlobal("fetch", (url: string) =>
    Promise.resolve(
      Response.json(
        url.includes("/day?")
          ? { routine: [], done: [], plan: null, assistant: null }
          : url.includes("/activity")
            ? {
                isPaused: false,
                browsers: [],
                totals: {},
                top: [],
                streakSeconds: 0,
                limitSeconds: 0,
              }
            : { events: [], tasks: [], calendarOk: true, tasksOk: true },
      ),
    ),
  );
  await refreshMyDay();
  expect(useMyDay.getState().hasCompanion).toBe(true);

  vi.stubGlobal("fetch", () => Promise.reject(new TypeError("refused")));
  await refreshMyDay();
  expect(useMyDay.getState()).toMatchObject({ hasCompanion: true, isOffline: true });
});

it("asks the light helper for no activity", async () => {
  const asked: string[] = [];
  vi.stubGlobal("fetch", (url: string) => {
    asked.push(new URL(url).pathname);
    return Promise.resolve(
      Response.json(
        url.includes("/day?")
          ? { routine: [], done: [], plan: null, assistant: null, isLite: true }
          : { events: [], tasks: [], calendarOk: true, tasksOk: true },
      ),
    );
  });
  await refreshMyDay();
  expect(asked).toEqual(["/day", "/lark"]);
  expect(useMyDay.getState()).toMatchObject({ isLite: true, hasCompanion: true, activity: null });
});
