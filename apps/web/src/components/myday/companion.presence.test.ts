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

it("shows the memory only when this helper keeps one", async () => {
  const day = { routine: [], done: [], plan: null, assistant: null };
  const activity = {
    isPaused: false,
    browsers: [],
    totals: {},
    top: [],
    streakSeconds: 0,
    limitSeconds: 0,
  };
  const answer = (memory: () => Response) =>
    vi.stubGlobal("fetch", (url: string) =>
      Promise.resolve(
        url.endsWith("/memory")
          ? memory()
          : Response.json(
              url.includes("/day?") ? day : url.includes("/activity") ? activity : { events: [] },
            ),
      ),
    );
  answer(() => Response.json({ error: "path" }, { status: 404 }));
  await refreshMyDay();
  expect(useMyDay.getState()).toMatchObject({ isOffline: false, hasMemory: false });

  answer(() =>
    Response.json({
      items: [],
      skills: [],
      suggestions: [],
      habits: [],
      shortcuts: [],
      orders: [],
    }),
  );
  await refreshMyDay();
  expect(useMyDay.getState().hasMemory).toBe(true);
});
