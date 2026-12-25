import * as Schema from "effect/Schema";
import { create } from "zustand";

import { readLocalStorageValue, writeLocalStorageValue } from "../../hooks/useLocalStorage";
import {
  readPage,
  readTranslationState,
  type TranslationState,
  translateTexts,
} from "../companion/companion";
import { type ArticleText, articleText } from "./articleText";
import { EMPTY_NEWS, mergeNews, NEWS_STALE_MS, NewsCache, type NewsItem } from "./news.logic";
import { readNewsSources } from "./newsSources";

export const NEWS_KEY = "t3code:news:v2";
export const VIETNAMESE_KEY = "t3code:news:vi:v1";
const FIRST_CHECK_MS = 20_000;
const CHECK_MS = 60_000;
const BATCH = 24;

export const Vietnamese = Schema.Record(
  Schema.String,
  Schema.Struct({ title: Schema.String, summary: Schema.String }),
);
export type Vietnamese = typeof Vietnamese.Type;
export const NO_VIETNAMESE: Vietnamese = {};

export const useNewsStatus = create<{
  readonly isLoading: boolean;
  readonly translation: TranslationState | "unknown";
}>(() => ({ isLoading: false, translation: "unknown" }));

const readNews = () => readLocalStorageValue<NewsCache, NewsCache>(NEWS_KEY, EMPTY_NEWS, NewsCache);
const readVietnamese = () =>
  readLocalStorageValue<Vietnamese, Vietnamese>(VIETNAMESE_KEY, NO_VIETNAMESE, Vietnamese);

let translating: Promise<void> | null = null;

/** Translates what is not translated yet and forgets what is no longer in the news. */
export function translateNews(): Promise<void> {
  translating ??= (async () => {
    const translation = await readTranslationState();
    useNewsStatus.setState({ translation });
    if (translation !== "ready") return;
    const known = readVietnamese();
    const items = readNews().items;
    const missing = items.filter((item) => known[item.id] === undefined);
    for (let start = 0; start < missing.length; start += BATCH) {
      const batch = missing.slice(start, start + BATCH);
      const texts = await translateTexts(batch.flatMap(({ title, summary }) => [title, summary]));
      const live = new Set(readNews().items.map((item) => item.id));
      writeLocalStorageValue<Vietnamese, Vietnamese>(
        VIETNAMESE_KEY,
        (before) =>
          Object.fromEntries([
            ...Object.entries(before).filter(([id]) => live.has(id)),
            ...batch.map(({ id }, index) => [
              id,
              { title: texts[index * 2]!, summary: texts[index * 2 + 1]! },
            ]),
          ]),
        NO_VIETNAMESE,
        Vietnamese,
      );
    }
  })()
    .catch((error: unknown) => console.warn("News was not translated.", error))
    .finally(() => {
      translating = null;
    });
  return translating;
}

export async function refreshNews(): Promise<void> {
  if (useNewsStatus.getState().isLoading) return;
  useNewsStatus.setState({ isLoading: true });
  try {
    const answers = await readNewsSources(Date.now());
    writeLocalStorageValue<NewsCache, NewsCache>(
      NEWS_KEY,
      (before) => mergeNews(before, answers, Date.now()),
      EMPTY_NEWS,
      NewsCache,
    );
  } finally {
    useNewsStatus.setState({ isLoading: false });
  }
  await translateNews();
}

export function refreshNewsWhenStale(): void {
  if (Date.now() - readNews().askedAt >= NEWS_STALE_MS) void refreshNews();
}

let isStarted = false;
/** Reads the news every hour, whether or not the News page is open. */
export function startNewsRefresh(): void {
  if (isStarted) return;
  isStarted = true;
  window.setTimeout(refreshNewsWhenStale, FIRST_CHECK_MS);
  window.setInterval(refreshNewsWhenStale, CHECK_MS);
}

export interface NewsArticle {
  readonly original: ArticleText;
  /** Null when this Mac could not translate it. */
  readonly vietnamese: Pick<ArticleText, "description" | "points"> | null;
}

const KEPT_ARTICLES = 60;
const articles = new Map<string, NewsArticle>();
export const cachedArticle = (item: NewsItem) => articles.get(item.id);

/** Reads the page behind an item and translates its opening. */
export async function readArticle(item: NewsItem): Promise<NewsArticle> {
  const cached = articles.get(item.id);
  if (cached) return cached;
  // X shows its posts to signed-in readers only, and the feed already holds the whole post.
  if (item.source === "x") throw new Error("Posts have no page to read");
  const original = articleText((await readPage(item.url)).html);
  const { description, points } = original;
  const texts = await translateTexts([description, ...points]).catch(() => null);
  const article = {
    original,
    vietnamese: texts && { description: texts[0]!, points: texts.slice(1) },
  };
  // An untranslated one is asked again once translation works.
  if (texts) articles.set(item.id, article);
  if (articles.size > KEPT_ARTICLES) articles.delete(articles.keys().next().value!);
  return article;
}
