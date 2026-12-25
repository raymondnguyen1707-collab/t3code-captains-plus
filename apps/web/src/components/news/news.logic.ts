/* oxlint-disable t3code/no-untranslated-copy -- This belongs to a personal fork and is Vietnamese by design. */
import * as Schema from "effect/Schema";

export const Topic = Schema.Literals(["ai", "ecom"]);
export type Topic = typeof Topic.Type;
export const NEWS_TOPIC_KEY = "t3code:news:topic:v1";

export const NewsItem = Schema.Struct({
  id: Schema.String,
  source: Schema.String,
  topic: Topic,
  title: Schema.String,
  summary: Schema.String,
  url: Schema.String,
  /** Who wrote it, when that matters more than the source: an X account. */
  author: Schema.NullOr(Schema.String),
  at: Schema.Number,
  /** Likes, points and the like. Null when the source does not say. */
  engagement: Schema.NullOr(Schema.Number),
  engagementText: Schema.NullOr(Schema.String),
  /** Where people talk about it, when that is not the article itself. */
  discussion: Schema.NullOr(Schema.String),
});
export type NewsItem = typeof NewsItem.Type;

const SourceState = Schema.Struct({ id: Schema.String, count: Schema.Number, ok: Schema.Boolean });
export type SourceState = typeof SourceState.Type;

export const NewsCache = Schema.Struct({
  /** When the sources were last asked, whether or not they answered. */
  askedAt: Schema.Number,
  items: Schema.Array(NewsItem),
  sources: Schema.Array(SourceState),
});
export type NewsCache = typeof NewsCache.Type;
export const EMPTY_NEWS: NewsCache = { askedAt: 0, items: [], sources: [] };

const HOUR = 3_600_000;
export const NEWS_STALE_MS = HOUR;
export const NEWS_WINDOW_MS = 72 * HOUR;

const AI_WORDS =
  /\b(ai|a\.i\.|llms?|gpt[-\w.]*|chatgpt|openai|codex|anthropic|claude|opus|sonnet|gemini|deepmind|mistral|qwen|deepseek|kimi|glm[-\w.]*|llama|agents?|agentic|neural|diffusion|inference|hugging ?face|copilot|cursor|sora|veo|muse)\b/gi;
const ECOM_WORDS =
  /\b(e-?commerce|shopify|amazon|walmart|temu|shein|etsy|ebay|tiktok|instagram|facebook|meta|google ads?|retail media|advertis\w*|ads?|creators?|influencers?|ugc|checkout|conversions?|cart|marketplaces?|dtc|d2c|tariffs?|shipping|fulfil?lment|returns?|payments?|stripe|paypal|klaviyo|subscriptions?|shopping|supplements?|wellness|holiday sales)\b/gi;

const distinct = (text: string, words: RegExp) =>
  new Set((text.match(words) ?? []).map((word) => word.toLowerCase().replace(/s$/, ""))).size;

/** The topic a general source's headline belongs to, or null for neither. */
export function topicOf(title: string): Topic | null {
  if (distinct(title, AI_WORDS) > 0) return "ai";
  // Words such as "returns" and "meta" mean something else in general news, so ask for two.
  return /\b(e-?commerce|shopify|temu|shein|etsy)\b/i.test(title) || distinct(title, ECOM_WORDS) > 1
    ? "ecom"
    : null;
}

interface CategoryRule {
  readonly id: string;
  readonly topic: Topic;
  readonly label: string;
  readonly words: RegExp;
}

/** First match wins, so the narrow ones come first. */
export const CATEGORIES = [
  {
    id: "ai-safety",
    topic: "ai",
    label: "Luật & an toàn",
    words:
      /\b(safety|regulat\w*|lawsuits?|sues?|sued|court|copyright|privacy|security|vulnerabilit\w*|hack\w*|breach\w*|ban(s|ned)?|bill|law|senate|congress|eu ai act|jailbreak\w*)\b/i,
  },
  {
    id: "ai-media",
    topic: "ai",
    label: "Ảnh, video, giọng nói",
    words:
      /\b(videos?|images?|photos?|voices?|speech|audio|music|sora|veo|kling|runway|midjourney|flux|seedance|elevenlabs|diffusion|avatars?|text-to-\w+)\b/i,
  },
  {
    id: "ai-models",
    topic: "ai",
    label: "Model mới",
    words:
      /\b(gpt-?\d[\w.]*|(claude|opus|sonnet|haiku|gemini|qwen|deepseek|kimi|glm|llama|mistral|grok)[- ]?\w*\d[\w.]*|new models?|models?|weights|open[- ]weights?|benchmarks?|context window|tokens?|inference|quantiz\w*)\b/i,
  },
  {
    id: "ai-agents",
    topic: "ai",
    label: "Agent & công cụ",
    words:
      /\b(agents?|agentic|mcp|codex|claude code|cursor|copilot|coding|ides?|cli|sdk|api|workflows?|automat\w*|prompts?|skills?|tools?|open[- ]?source|plugins?)\b/i,
  },
  {
    id: "ai-business",
    topic: "ai",
    label: "Công ty & vốn",
    words:
      /\b(rais(es|ed|ing)|funding|valuation|billion|million|ipo|acqui\w*|revenue|investors?|startups?|ceo|layoffs?|jobs?|hir(es|ed|ing)|deals?|partner\w*|data ?cent(er|re)s?|chips?|nvidia)\b/i,
  },
  {
    id: "ec-health",
    topic: "ecom",
    label: "Sức khỏe & thực phẩm bổ sung",
    words:
      /\b(supplements?|vitamins?|wellness|nutrition\w*|gummies|protein|probiotic\w*|fda|health\w*|beauty|skincare)\b/i,
  },
  {
    id: "ec-search",
    topic: "ecom",
    label: "SEO & tìm kiếm",
    words:
      /\b(seo|search (console|results?|engines?)|google search|serps?|ai overviews?|ai mode|rankings?|crawl\w*|index\w*|backlinks?)\b/i,
  },
  {
    id: "ec-logistics",
    topic: "ecom",
    label: "Vận chuyển & thuế",
    words:
      /\b(tariffs?|shipping|shipments?|freight|logistics|fulfil?lment|warehous\w*|deliver\w*|supply chains?|imports?|customs|de minimis|ups|fedex|usps|ports?|carriers?|trucking)\b/i,
  },
  {
    id: "ec-ads",
    topic: "ecom",
    label: "Quảng cáo & social",
    words:
      /\b(ads?|advertis\w*|campaigns?|meta|facebook|instagram|tiktok|youtube|pinterest|snap(chat)?|reddit|creators?|influencers?|ugc|marketers?|marketing|retail media|brands?|cmo|agenc(y|ies)|attribution)\b/i,
  },
  {
    id: "ec-platforms",
    topic: "ecom",
    label: "Sàn & cửa hàng online",
    words:
      /\b(shopify|amazon|temu|shein|etsy|ebay|walmart marketplace|marketplaces?|e-?commerce|online|checkout|payments?|stripe|paypal|klarna|subscriptions?|dtc|d2c|apps?)\b/i,
  },
] as const satisfies ReadonlyArray<CategoryRule>;
const REST = {
  ai: { id: "ai-rest", topic: "ai", label: "AI khác" },
  ecom: { id: "ec-rest", topic: "ecom", label: "Bán lẻ" },
} as const;
export type Category = (typeof CATEGORIES)[number] | (typeof REST)[Topic];

/** What a source writes about when the headline does not say. */
const SOURCE_CATEGORY: Readonly<Record<string, string>> = {
  sej: "ec-search",
  supplychaindive: "ec-logistics",
  ppcland: "ec-ads",
  marketingdive: "ec-ads",
  socialmediatoday: "ec-ads",
};

export function categoryOf(
  item: Pick<NewsItem, "topic" | "title" | "summary" | "source">,
): Category {
  const rules = CATEGORIES.filter((rule) => rule.topic === item.topic);
  return (
    rules.find((rule) => rule.words.test(item.title)) ??
    rules.find((rule) => rule.id === SOURCE_CATEGORY[item.source]) ??
    rules.find((rule) => rule.words.test(item.summary)) ??
    REST[item.topic]
  );
}

/** The categories that have items, busiest first. */
export function categoryCounts(items: ReadonlyArray<NewsItem>) {
  const counts = new Map<string, { category: Category; count: number }>();
  for (const item of items) {
    const category = categoryOf(item);
    const entry = counts.get(category.id) ?? { category, count: 0 };
    entry.count += 1;
    counts.set(category.id, entry);
  }
  return [...counts.values()].toSorted((left, right) => right.count - left.count);
}

/** Who published it, which is not always who told us about it. */
export function publisherOf(item: Pick<NewsItem, "source" | "url" | "author">, label: string) {
  const host = new URL(item.url).host.replace(/^www\./, "");
  if (item.source === "x") return { name: item.author ?? "X", via: "X", host };
  if (item.source === "hn")
    return host === "news.ycombinator.com"
      ? { name: "Hacker News", via: null, host }
      : { name: host, via: "Hacker News", host };
  if (item.source === "inbrief") return { name: item.author ?? host, via: "InBrief", host };
  return { name: label, via: null, host };
}

/** Keeps web links only, so a feed cannot put a script or a local file behind a headline. */
export function webUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value.trim());
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : null;
  } catch {
    return null;
  }
}

const sameStory = (item: NewsItem) =>
  item.title
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

export function dedupe(items: ReadonlyArray<NewsItem>): ReadonlyArray<NewsItem> {
  const seen = new Set<string>();
  return items.filter((item) => {
    const keys = [item.url, sameStory(item)];
    if (keys.some((key) => seen.has(key))) return false;
    for (const key of keys) seen.add(key);
    return true;
  });
}

/** New answers, plus the last known items of a source that did not answer this time. */
export function mergeNews(
  before: NewsCache,
  answers: ReadonlyArray<{ readonly id: string; readonly items: ReadonlyArray<NewsItem> | null }>,
  now: number,
): NewsCache {
  const items = answers.flatMap(
    ({ id, items: fresh }) => fresh ?? before.items.filter((item) => item.source === id),
  );
  return {
    askedAt: now,
    items: dedupe(items.filter((item) => item.at > now - NEWS_WINDOW_MS && item.at < now + HOUR)),
    sources: answers.map(({ id, items: fresh }) => ({
      id,
      count: fresh?.length ?? 0,
      ok: fresh !== null,
    })),
  };
}

/** Best first. Reactions are compared within a source: 500 points on one is not 500 likes on another. */
export function rankNews(
  items: ReadonlyArray<NewsItem>,
  topic: Topic,
  now: number,
): ReadonlyArray<NewsItem> {
  const pool = items.filter((item) => item.topic === topic);
  const scored = pool.map((item) => {
    const { engagement } = item;
    const relevance =
      Math.min(
        3,
        distinct(`${item.title} ${item.summary}`, topic === "ai" ? AI_WORDS : ECOM_WORDS),
      ) / 3;
    const recency = Math.exp(-Math.max(0, now - item.at) / (36 * HOUR));
    if (engagement === null) return { item, score: 0.5 * relevance + 0.35 * recency };
    const peers = pool.filter((peer) => peer.source === item.source && peer.engagement !== null);
    const heat = peers.filter((peer) => peer.engagement! <= engagement).length / peers.length;
    return { item, score: 0.55 * heat + 0.25 * relevance + 0.2 * recency };
  });
  return scored
    .toSorted((left, right) => right.score - left.score || right.item.at - left.item.at)
    .map(({ item }) => item);
}

const FEWEST = 8;
const MOST = 25;
const PER_AUTHOR = 2;

/** The top fifth of a ranked list. One account or source only takes it over when little else is left. */
export function topFifth(ranked: ReadonlyArray<NewsItem>): ReadonlyArray<NewsItem> {
  const size = Math.min(ranked.length, MOST, Math.max(FEWEST, Math.ceil(ranked.length * 0.2)));
  const perSource = Math.ceil(size / 2);
  const counts = new Map<string, number>();
  const count = (key: string) => counts.get(key) ?? 0;
  const picked: NewsItem[] = [];
  const passed: NewsItem[] = [];
  for (const item of ranked) {
    if (picked.length === size) break;
    const source = `source:${item.source}`;
    const author = `author:${item.author}`;
    if (count(source) >= perSource || (item.author !== null && count(author) >= PER_AUTHOR)) {
      passed.push(item);
      continue;
    }
    counts.set(source, count(source) + 1);
    counts.set(author, count(author) + 1);
    picked.push(item);
  }
  return [...picked, ...passed.slice(0, size - picked.length)];
}

export function agoText(at: number, now: number): string {
  const minutes = Math.max(0, Math.floor((now - at) / 60_000));
  if (minutes < 1) return "vừa xong";
  if (minutes < 60) return `${minutes} phút trước`;
  const hours = Math.floor(minutes / 60);
  return hours < 24 ? `${hours} giờ trước` : `${Math.floor(hours / 24)} ngày trước`;
}
