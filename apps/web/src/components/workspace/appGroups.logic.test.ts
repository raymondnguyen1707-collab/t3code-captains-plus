import { describe, expect, it } from "vite-plus/test";

import {
  NO_APP_GROUPS,
  addGroup,
  addLink,
  arrangeApps,
  moveApp,
  moveGroup,
  removeGroup,
  removeLink,
  toggleApp,
} from "./appGroups.logic";

const KNOWN = [
  { key: "dev", category: "Development" },
  { key: "gpt", category: "AI Tools" },
  { key: "chat", category: "Messaging" },
  { key: "mail", category: "Messaging" },
];
const start = arrangeApps(NO_APP_GROUPS, KNOWN);
const shape = ({ groups }: typeof start) =>
  groups.map(({ id, apps }) => `${id}: ${apps.join(" ")}`);

describe("app groups", () => {
  it("makes a group for each category", () => {
    expect(shape(start)).toEqual(["Messaging: chat mail", "AI Tools: gpt", "Development: dev"]);
  });

  it("puts a new app in its group, and keeps the place of one this build lacks", () => {
    const moved = moveApp(start, "gpt", { group: "Messaging" });
    const without = arrangeApps(moved, KNOWN.slice(0, 1));
    expect(shape(without)[0]).toBe("Messaging: chat mail gpt");
    const more = arrangeApps(without, [...KNOWN, { key: "sms", category: "Messaging" }]);
    expect(shape(more)[0]).toBe("Messaging: chat mail gpt sms");
  });

  it("moves an app within a group in both directions, and into another", () => {
    expect(shape(moveApp(start, "chat", { app: "mail" }))[0]).toBe("Messaging: mail chat");
    expect(shape(moveApp(start, "mail", { app: "chat" }))[0]).toBe("Messaging: mail chat");
    expect(shape(moveApp(start, "dev", { app: "mail" }))).toEqual([
      "Messaging: chat dev mail",
      "AI Tools: gpt",
      "Development: ",
    ]);
  });

  it("reorders groups, and never loses the apps of a removed one", () => {
    expect(shape(moveGroup(start, "Development", "Messaging"))[0]).toBe("Development: dev");
    expect(shape(removeGroup(start, "Messaging"))).toEqual([
      "AI Tools: gpt chat mail",
      "Development: dev",
    ]);
    const single = addGroup(NO_APP_GROUPS, "a", "A");
    expect(removeGroup(single, "a")).toBe(single);
  });
});

describe("apps that start off", () => {
  it("adds and removes one, and keeps the sites added by address", () => {
    const on = toggleApp(NO_APP_GROUPS, "app:reddit", true);
    expect(on.added).toEqual(["app:reddit"]);
    expect(toggleApp(on, "app:reddit", true).added).toEqual([]);
    expect(toggleApp(NO_APP_GROUPS, "app:x", false).hidden).toEqual(["app:x"]);
    const linked = addLink(on, "one", " ", "https://example.com/feed");
    expect(linked.links).toEqual([
      { id: "one", name: "example.com", url: "https://example.com/feed" },
    ]);
    expect(removeLink(linked, "one").links).toEqual([]);
  });
});
