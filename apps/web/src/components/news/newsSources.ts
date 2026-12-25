/* oxlint-disable t3code/no-untranslated-copy -- This belongs to a personal fork and is Vietnamese by design. */
import { leadSentences } from "./articleText";
import { NEWS_WINDOW_MS, type NewsItem, type Topic, topicOf, webUrl } from "./news.logic";

/** Public feeds that need no key and that a browser may read directly. */
export interface NewsSource {
  readonly id: string;
  readonly label: string;
  readonly home: string;
  readonly read: (now: number) => Promise<ReadonlyArray<NewsItem>>;
}

const SUMMARY_LENGTH = 900;
const POST_TITLE_LENGTH = 130;
const number = new Intl.NumberFormat("vi-VN");

async function ask(url: string): Promise<Response> {
  const response = await fetch(url, {
    credentials: "omit",
    referrerPolicy: "no-referrer",
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) throw new Error(`${new URL(url).host} answered ${response.status}`);
  return response;
}

type Fields = Readonly<Record<string, unknown>>;
const fields = (value: unknown): Fields =>
  typeof value === "object" && value !== null ? (value as Fields) : {};
const list = (value: unknown): ReadonlyArray<Fields> =>
  Array.isArray(value) ? value.map(fields) : [];
const text = (value: unknown) => (typeof value === "string" ? value : "");
const count = (value: unknown) => (typeof value === "number" && value >= 0 ? value : 0);

/** Feed text can hold HTML. A parsed document runs no scripts and loads nothing. */
const plain = (html: string) =>
  (new DOMParser().parseFromString(html, "text/html").body.textContent ?? "")
    .replace(/\s+/g, " ")
    .trim();
const short = (value: string) =>
  value.length > SUMMARY_LENGTH ? `${value.slice(0, SUMMARY_LENGTH).trimEnd()}…` : value;

function item(
  source: string,
  topic: Topic,
  parts: { readonly url: unknown; readonly title: string; readonly at: unknown } & Partial<
    Pick<NewsItem, "summary" | "author" | "engagement" | "engagementText" | "discussion">
  >,
): ReadonlyArray<NewsItem> {
  const url = webUrl(parts.url);
  const at = Date.parse(text(parts.at));
  if (url === null || Number.isNaN(at) || parts.title === "") return [];
  return [
    {
      id: `${source}:${url}`,
      source,
      topic,
      title: parts.title,
      summary: short(parts.summary ?? ""),
      url,
      author: parts.author ?? null,
      at,
      engagement: parts.engagement ?? null,
      engagementText: parts.engagementText ?? null,
      discussion: parts.discussion ?? null,
    },
  ];
}

const rss = (id: string, label: string, home: string, feed: string): NewsSource => ({
  id,
  label,
  home,
  read: async () => {
    const xml = new DOMParser().parseFromString(await (await ask(feed)).text(), "text/xml");
    if (xml.querySelector("parsererror")) throw new Error(`${label} sent a broken feed`);
    return [...xml.querySelectorAll("item")].flatMap((entry) => {
      const read = (name: string) => entry.querySelector(name)?.textContent ?? "";
      return item(id, "ecom", {
        url: read("link"),
        title: plain(read("title")).replace(/ via @.*$/, ""),
        summary: plain(read("description")),
        at: read("pubDate"),
      });
    });
  },
});

export const NEWS_SOURCES: ReadonlyArray<NewsSource> = [
  {
    id: "x",
    label: "X",
    home: "https://github.com/zarazhangrui/follow-builders",
    read: async () => {
      const feed = fields(
        await (
          await ask(
            "https://raw.githubusercontent.com/zarazhangrui/follow-builders/main/feed-x.json",
          )
        ).json(),
      );
      return list(feed.x).flatMap((account) =>
        list(account.tweets).flatMap((tweet) => {
          const words = text(tweet.text)
            .replace(/https:\/\/t\.co\/\w+/g, "")
            .replace(/\s+/g, " ")
            .trim();
          // Replies, later parts of a thread and one-liners make no sense away from their conversation.
          if (/^(@|(?!1\/)\d+\/)/.test(words) || words.length < 40) return [];
          const likes = count(tweet.likes);
          const title = leadSentences(words, POST_TITLE_LENGTH);
          return item("x", "ai", {
            url: tweet.url,
            title,
            summary: title === words ? "" : words,
            at: tweet.createdAt,
            author: text(account.name) || text(account.handle),
            engagement: likes + 3 * count(tweet.retweets),
            engagementText: `${number.format(likes)} thích`,
          });
        }),
      );
    },
  },
  {
    id: "hn",
    label: "Hacker News",
    home: "https://news.ycombinator.com",
    read: async (now) => {
      const since = Math.floor((now - NEWS_WINDOW_MS) / 1000);
      const query = `tags=story&numericFilters=points%3E50,created_at_i%3E${since}&hitsPerPage=300`;
      const found = fields(
        await (await ask(`https://hn.algolia.com/api/v1/search?${query}`)).json(),
      );
      return list(found.hits).flatMap((hit) => {
        const title = text(hit.title);
        const topic = topicOf(title);
        if (topic === null) return [];
        const [points, comments] = [count(hit.points), count(hit.num_comments)];
        const discussion = `https://news.ycombinator.com/item?id=${text(hit.objectID)}`;
        return item("hn", topic, {
          url: webUrl(hit.url) ?? discussion,
          discussion,
          title,
          at: hit.created_at,
          engagement: points + comments,
          engagementText: `${number.format(points)} điểm, ${number.format(comments)} bình luận`,
        });
      });
    },
  },
  {
    id: "inbrief",
    label: "InBrief",
    home: "https://inbrief.info",
    read: async () => {
      const feed = fields(
        await (await ask("https://inbrief.info/api/feed/?lang=en&hours=72")).json(),
      );
      return list(feed.articles).flatMap((article) =>
        item("inbrief", "ai", {
          url: article.url,
          title: plain(text(article.title)),
          summary: plain(text(article.summary).replaceAll("**", "")),
          at: article.published_at,
          author: text(article.source) || null,
        }),
      );
    },
  },
  rss(
    "retaildive",
    "Retail Dive",
    "https://www.retaildive.com",
    "https://www.retaildive.com/feeds/news/",
  ),
  rss("ppcland", "PPC Land", "https://ppc.land", "https://ppc.land/rss/"),
  rss(
    "marketingdive",
    "Marketing Dive",
    "https://www.marketingdive.com",
    "https://www.marketingdive.com/feeds/news/",
  ),
  rss(
    "socialmediatoday",
    "Social Media Today",
    "https://www.socialmediatoday.com",
    "https://www.socialmediatoday.com/feeds/news/",
  ),
  rss(
    "supplychaindive",
    "Supply Chain Dive",
    "https://www.supplychaindive.com",
    "https://www.supplychaindive.com/feeds/news/",
  ),
  rss(
    "sej",
    "Search Engine Journal",
    "https://www.searchenginejournal.com",
    "https://www.searchenginejournal.com/feed/",
  ),
];

export const readNewsSources = (now: number) =>
  Promise.all(
    NEWS_SOURCES.map(async ({ id, read }) => {
      try {
        return { id, items: await read(now) };
      } catch (error) {
        console.warn(`News source ${id} did not answer.`, error);
        return { id, items: null };
      }
    }),
  );

export const sourceLabel = (id: string) =>
  NEWS_SOURCES.find((source) => source.id === id)?.label ?? id;
