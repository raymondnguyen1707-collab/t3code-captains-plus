import { describe, expect, it } from "vite-plus/test";

import {
  brainOf,
  foldersOf,
  linkNotes,
  notesNamed,
  openLink,
  resolveLink,
  splitNote,
  suggestNotes,
  takePictures,
} from "./brain.logic";
import { layoutBrain } from "./brainLayout";

const brain = brainOf(
  "v",
  [
    ["AGENTS.md", "Agents", 1, 1],
    ["02_Projects/A/Một.md", "Một", 1, 1],
    ["02_Projects/A/sub/Hai.md", "Hai", 1, 1],
    ["99_Archive/old/x/Hai.md", "Hai cũ", 1, 1],
    ["@skills/a/x/SKILL.md", "x", 1, 1],
  ],
  [1, 2, 1, 4],
);

describe("brain", () => {
  it("counts links both ways", () => {
    expect(brain.degrees).toEqual([0, 2, 1, 0, 1]);
    expect(brain.to[2]).toEqual([1]);
    expect(brain.notes.map(({ kind }) => kind)).toEqual([
      "agent",
      "project",
      "project",
      "archive",
      "skill",
    ]);
  });
  it("finds what a link means", () => {
    const from = "02_Projects/A/Một.md";
    expect(resolveLink(brain, from, "Hai")).toBe("02_Projects/A/sub/Hai.md");
    expect(resolveLink(brain, from, "sub/Hai.md#phần")).toBe("02_Projects/A/sub/Hai.md");
    expect(resolveLink(brain, from, "../../../03_agents/skills/a/x/SKILL.md")).toBe(
      "@skills/a/x/SKILL.md",
    );
    expect(resolveLink(brain, "@skills/a/x/SKILL.md", "../../../../01_brain/AGENTS.md")).toBe(
      "AGENTS.md",
    );
    expect(resolveLink(brain, from, "không có")).toBeNull();
  });
  it("links notes outside code", () => {
    const hai = `#brain:${encodeURIComponent("02_Projects/A/sub/Hai.md")}`;
    expect(
      linkNotes(
        brain,
        "AGENTS.md",
        "[[Hai|số hai]] `[[Hai]]` [b](02_Projects/A/sub/Hai.md) [w](https://x.y/a.md)",
      ),
    ).toBe(`[số hai](${hai}) \`[[Hai]]\` [b](${hai}) [w](https://x.y/a.md)`);
    expect(linkNotes(brain, "AGENTS.md", "| [[Hai\\|t]] |")).toBe(`| [t](${hai}) |`);
  });
  it("reads properties, pictures and named notes", () => {
    expect(splitNote('---\nstatus: active\nsource: "a: b"\narea: null\n---\n# T')).toEqual({
      properties: [
        { key: "status", value: "active" },
        { key: "source", value: "a: b" },
      ],
      body: "# T",
    });
    expect(takePictures("![[a/b.png]] ![c](d%20e.jpg) ![w](https://x/y.png)").pictures).toEqual([
      { path: "a/b.png", alt: "b.png" },
      { path: "d e.jpg", alt: "c" },
    ]);
    expect(
      notesNamed(
        brain,
        "cat /U/01_brain/02_Projects/A/Một.md ../03_agents/skills/a/x/SKILL.md no.md",
      ),
    ).toEqual(["02_Projects/A/Một.md", "@skills/a/x/SKILL.md"]);
  });
  it("builds folders and suggests links", () => {
    const projects = foldersOf(brain.notes).folders.find(({ name }) => name === "02_Projects")!;
    expect(projects.count).toBe(2);
    expect(projects.folders[0]!.folders[0]!.path).toBe("02_Projects/A/sub");
    expect(openLink("xem [[mo", 8)).toEqual({ at: 6, query: "mo" });
    expect(openLink("xem [[mo]] ", 11)).toBeNull();
    expect(suggestNotes(brain, "mot").map(({ title }) => title)).toEqual(["Một"]);
  });
  it("places every note, the same way each time", () => {
    const input = {
      kinds: brain.notes.map(({ kind }) => kind),
      groups: brain.notes.map(({ group }) => group),
      degrees: brain.degrees,
      links: brain.links,
    };
    const places = layoutBrain(input);
    expect(places.every(Number.isFinite)).toBe(true);
    expect(layoutBrain(input)).toEqual(places);
  });
});
