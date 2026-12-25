import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import { useMacWork, workOnMac } from "./companion";

afterEach(() => vi.unstubAllGlobals());

describe("work on the Mac", () => {
  it("is counted until the last request ends, also when one fails", async () => {
    const answers: Array<(reply: Response | Error) => void> = [];
    vi.stubGlobal(
      "fetch",
      () =>
        new Promise<Response>((resolve, reject) => {
          answers.push((reply) => (reply instanceof Error ? reject(reply) : resolve(reply)));
        }),
    );
    const first = workOnMac("mở lịch");
    const second = workOnMac("rồi đóng");
    expect(useMacWork.getState().running).toBe(2);
    answers[1]!(Response.json({ isDone: true, text: "Đã thêm" }));
    await second;
    expect(useMacWork.getState().running).toBe(1);
    answers[0]!(new Error("gone"));
    await expect(first).rejects.toThrow();
    expect(useMacWork.getState().running).toBe(0);
  });
});
