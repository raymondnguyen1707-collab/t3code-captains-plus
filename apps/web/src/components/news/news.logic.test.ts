import { describe, expect, it } from "vite-plus/test";

import { leadSentences } from "./articleText";

import {
  agoText,
  categoryOf,
  EMPTY_NEWS,
  mergeNews,
  type NewsItem,
  publisherOf,
  rankNews,
  topFifth,
  topicOf,
  webUrl,
} from "./news.logic";

const NOW = Date.UTC(2026, 11, 24, 12);
const HOUR = 3_600_000;
const make = (id: string, over: Partial<NewsItem> = {}): NewsItem => ({
  id,
  source: "hn",
  topic: "ai",
  title: `Story ${id}`,
  summary: "",
  url: `https://example.com/${id}`,
  author: null,
  at: NOW - HOUR,
  engagement: 100,
  engagementText: null,
  discussion: null,
  ...over,
});

describe("news", () => {
  it("sorts general headlines into a topic, or drops them", () => {
    expect(topicOf("Claude Opus 5.6 requires data retention")).toBe("ai");
    expect(topicOf("Shopify opens a new office")).toBe("ecom");
    expect(topicOf("Starship Caught")).toBeNull();
    expect(topicOf("The return of the king returns")).toBeNull();
  });

  it("only accepts web links", () => {
    expect(webUrl("https://x.com/a")).toBe("https://x.com/a");
    expect(webUrl("javascript:alert(1)")).toBeNull();
    expect(webUrl("file:///etc/passwd")).toBeNull();
    expect(webUrl(undefined)).toBeNull();
  });

  it("keeps a silent source's last items, and drops old and repeated ones", () => {
    const before = { ...EMPTY_NEWS, items: [make("kept", { source: "x" })] };
    const merged = mergeNews(
      before,
      [
        { id: "x", items: null },
        {
          id: "hn",
          items: [
            make("a"),
            make("b", { title: "Story A!" }),
            make("old", { at: NOW - 80 * HOUR }),
          ],
        },
      ],
      NOW,
    );
    expect(merged.items.map(({ id }) => id)).toEqual(["kept", "a"]);
    expect(merged.sources).toEqual([
      { id: "x", count: 0, ok: false },
      { id: "hn", count: 3, ok: true },
    ]);
  });

  it("compares reactions within a source, not between sources", () => {
    const ranked = rankNews(
      [
        make("hn-top", { engagement: 200 }),
        make("hn-low", { engagement: 60 }),
        make("x-top", { source: "x", engagement: 40_000 }),
        make("x-low", { source: "x", engagement: 900 }),
      ],
      "ai",
      NOW,
    ).map(({ id }) => id);
    expect(ranked.slice(0, 2).toSorted()).toEqual(["hn-top", "x-top"]);
  });

  it("ranks a relevant headline above a vague one when nobody counts reactions", () => {
    const plain = { topic: "ecom", source: "rd", engagement: null } as const;
    const ranked = rankNews(
      [
        make("vague", { ...plain, title: "Company names CFO" }),
        make("useful", { ...plain, title: "Amazon and TikTok change ads checkout" }),
      ],
      "ecom",
      NOW,
    );
    expect(ranked[0]?.id).toBe("useful");
  });

  it("keeps a fifth, with at most two per account and half per source", () => {
    const items = [
      ...Array.from({ length: 60 }, (_, index) =>
        make(`x${index}`, { source: "x", author: "Sam" }),
      ),
      ...Array.from({ length: 40 }, (_, index) => make(`h${index}`)),
      ...Array.from({ length: 10 }, (_, index) => make(`i${index}`, { source: "inbrief" })),
    ];
    const top = topFifth(items);
    const from = (source: string) => top.filter((item) => item.source === source).length;
    expect([from("x"), from("hn"), from("inbrief")]).toEqual([2, 11, 9]);
    expect(topFifth(items.slice(60, 63))).toHaveLength(3);
  });

  it("says how long ago", () => {
    expect(agoText(NOW - 30_000, NOW)).toBe("vừa xong");
    expect(agoText(NOW - 5 * HOUR, NOW)).toBe("5 giờ trước");
    expect(agoText(NOW - 50 * HOUR, NOW)).toBe("2 ngày trước");
  });

  it("files a story under what it is about, and by its source when the headline does not say", () => {
    const category = (title: string, over: Partial<NewsItem> = {}) =>
      categoryOf(make(title, { title, ...over })).label;
    expect(category("Anthropic ships Claude Opus 5.6")).toBe("Model mới");
    expect(category("A coding agent that writes its own tests")).toBe("Agent & công cụ");
    expect(category("Startup raises $40 million")).toBe("Công ty & vốn");
    const shop = { topic: "ecom", source: "retaildive" } as const;
    expect(category("Temu faces new tariffs", shop)).toBe("Vận chuyển & thuế");
    expect(category("Company names CFO", shop)).toBe("Bán lẻ");
    expect(category("What changed this week", { ...shop, source: "sej" })).toBe("SEO & tìm kiếm");
  });

  it("names the publisher, not the feed that found the story", () => {
    const item = make("a", { url: "https://www.techcrunch.com/x", source: "hn" });
    expect(publisherOf(item, "Hacker News")).toMatchObject({
      name: "techcrunch.com",
      via: "Hacker News",
    });
    expect(publisherOf({ ...item, source: "retaildive" }, "Retail Dive").name).toBe("Retail Dive");
  });

  it("shortens a paragraph at the end of a sentence", () => {
    const first = "The retailer said on Monday that it will close forty stores before spring.";
    expect(
      leadSentences(`${first} It gave no list. ${"More words follow here. ".repeat(20)}`, 90),
    ).toBe(first);
    expect(leadSentences("word ".repeat(100), 50).endsWith("…")).toBe(true);
  });
});
