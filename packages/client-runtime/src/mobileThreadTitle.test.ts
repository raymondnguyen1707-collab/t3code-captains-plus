import { expect, it } from "vite-plus/test";

import { iosThreadMenuTitle } from "./mobileThreadTitle.ts";

const firstLine = (title: string) => iosThreadMenuTitle(title, "", 402, 2).title.split("\n")[0]!;

it("fits as many Vietnamese letters as plain ones", () => {
  expect(firstLine("Viết thử một trang giới thiệu").length).toBe(
    firstLine("Viet thu mot trang gioi thieu").length,
  );
});

it("keeps the whole title for a screen reader", () => {
  const { title } = iosThreadMenuTitle("Viết thử một trang giới thiệu", "", 402, 2);
  expect(title.replace("…\n", "")).toBe("Viết thử một trang giới thiệu");
});
