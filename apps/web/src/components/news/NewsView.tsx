/* oxlint-disable t3code/no-untranslated-copy -- This belongs to a personal fork and is Vietnamese by design. */
import { faviconUrlForOrigin } from "@t3tools/shared/favicon";
import * as Schema from "effect/Schema";
import { LanguagesIcon, NewspaperIcon, RefreshCwIcon } from "lucide-react";
import { useEffect, useState } from "react";

import { cn } from "~/lib/utils";
import { useLocalStorage } from "../../hooks/useLocalStorage";
import { useNowMinute } from "../../hooks/useNowMinute";
import { openTranslationSetup } from "../companion/companion";
import { useMyDay } from "../myday/mydayStore";
import { PageEmptyState } from "../PageEmptyState";
import { FaviconImage } from "../preview/PreviewFaviconIcon";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from "../ui/select";
import { ToggleGroup, ToggleGroupItem } from "../ui/toggle-group";
import {
  agoText,
  categoryCounts,
  categoryOf,
  EMPTY_NEWS,
  NEWS_TOPIC_KEY,
  NewsCache,
  type NewsItem,
  publisherOf,
  rankNews,
  Topic,
  topFifth,
} from "./news.logic";
import { NewsDialog } from "./NewsDialog";
import { NEWS_SOURCES, sourceLabel } from "./newsSources";
import {
  NEWS_KEY,
  NO_VIETNAMESE,
  refreshNews,
  refreshNewsWhenStale,
  translateNews,
  useNewsStatus,
  Vietnamese,
  VIETNAMESE_KEY,
} from "./newsStore";

const TOPICS = [
  { value: "ai", label: "AI" },
  { value: "ecom", label: "Ecommerce" },
] as const;
const AMOUNTS = [
  { value: "top", label: "Nổi bật" },
  { value: "all", label: "Tất cả" },
] as const;
const Amount = Schema.Literals(["top", "all"]);
const ReadIds = Schema.Array(Schema.String);
type ReadIds = typeof ReadIds.Type;
const NONE_READ: ReadIds = [];
const KEPT_READ = 500;
const TRANSLATION_CHECK_MS = 20_000;
const ALL = "all";

const CATEGORY_LOOK: Readonly<
  Record<string, "info" | "success" | "warning" | "error" | "secondary">
> = {
  "ai-models": "info",
  "ai-agents": "success",
  "ai-media": "warning",
  "ai-business": "secondary",
  "ai-safety": "error",
  "ec-ads": "info",
  "ec-platforms": "success",
  "ec-logistics": "warning",
  "ec-health": "error",
  "ec-search": "secondary",
};

function NewsCard(props: {
  readonly item: NewsItem;
  readonly vietnamese: Vietnamese[string] | undefined;
  readonly now: number;
  readonly isRead: boolean;
  readonly onOpen: () => void;
}) {
  const { item, vietnamese } = props;
  const category = categoryOf(item);
  const publisher = publisherOf(item, sourceLabel(item.source));
  const summary = vietnamese?.summary ?? item.summary;
  return (
    <button
      type="button"
      onClick={props.onOpen}
      className="flex h-full w-full cursor-pointer flex-col gap-2 rounded-xl border bg-card p-4 text-start outline-none hover:border-ring/50 hover:bg-accent/40 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
    >
      <span className="flex w-full items-center gap-2 text-muted-foreground text-xs">
        <FaviconImage
          sources={[faviconUrlForOrigin(item.url, 32)]}
          fallback={<NewspaperIcon className="size-4 shrink-0" />}
          className="size-4 shrink-0 rounded-sm object-contain"
        />
        <span className="min-w-0 truncate font-medium text-foreground">{publisher.name}</span>
        <span className="shrink-0 tabular-nums">{agoText(item.at, props.now)}</span>
        <Badge className="ms-auto" variant={CATEGORY_LOOK[category.id] ?? "secondary"}>
          {category.label}
        </Badge>
      </span>
      <span
        className={cn(
          "line-clamp-3 font-semibold text-base leading-snug wrap-anywhere",
          props.isRead && "text-muted-foreground",
        )}
      >
        {vietnamese?.title ?? item.title}
      </span>
      {summary ? (
        <span className="line-clamp-2 text-muted-foreground text-sm wrap-anywhere">{summary}</span>
      ) : null}
      {publisher.via || item.engagementText ? (
        <span className="mt-auto text-muted-foreground text-xs tabular-nums">
          {[publisher.via && `qua ${publisher.via}`, item.engagementText]
            .filter(Boolean)
            .join(" · ")}
        </span>
      ) : null}
    </button>
  );
}

/** Says why the news is in English, and offers the one step that fixes it. */
function TranslationNotice() {
  const translation = useNewsStatus((state) => state.translation);
  const hasCompanion = useMyDay((state) => state.hasCompanion);
  // The light helper does not translate.
  const isLite = useMyDay((state) => state.isLite);
  if (isLite) return null;
  if (translation === "ready" || translation === "unknown") return null;
  // Without the helper app there is no translation to fix, so English is simply the news.
  if (translation === "offline" && !hasCompanion) return null;
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-xl border bg-card p-3 text-sm">
      <LanguagesIcon className="size-4 shrink-0 text-muted-foreground" />
      <p className="min-w-0 flex-1 basis-60">
        {translation === "needs-download"
          ? "Tin đang hiện tiếng Anh. macOS cần tải gói dịch Anh sang Việt một lần, sau đó dịch ngay trên máy và miễn phí."
          : translation === "offline"
            ? "Tin đang hiện tiếng Anh vì T3 Companion trên máy này chưa chạy."
            : "Máy này không hỗ trợ dịch Anh sang Việt."}
      </p>
      {translation === "needs-download" ? (
        <Button size="sm" onClick={() => void openTranslationSetup()}>
          Bật dịch tiếng Việt
        </Button>
      ) : null}
    </div>
  );
}

/** AI and ecommerce news. The News page and the panel beside a thread show the same view. */
export function NewsView() {
  const [news] = useLocalStorage<NewsCache, NewsCache>(NEWS_KEY, EMPTY_NEWS, NewsCache);
  const [vietnamese] = useLocalStorage<Vietnamese, Vietnamese>(
    VIETNAMESE_KEY,
    NO_VIETNAMESE,
    Vietnamese,
  );
  const [topic, setTopic] = useLocalStorage<Topic, Topic>(NEWS_TOPIC_KEY, "ai", Topic);
  const [amount, setAmount] = useLocalStorage<"top" | "all", "top" | "all">(
    "t3code:news:amount:v1",
    "top",
    Amount,
  );
  const [readIds, setReadIds] = useLocalStorage<ReadIds, ReadIds>(
    "t3code:news:read:v1",
    NONE_READ,
    ReadIds,
  );
  const [categoryId, setCategoryId] = useState(ALL);
  const [source, setSource] = useState(ALL);
  const [openId, setOpenId] = useState<string | null>(null);
  const isLoading = useNewsStatus((state) => state.isLoading);
  const now = Date.parse(`${useNowMinute()}:00.000Z`);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- reads outside feeds on open, and notices when macOS finishes the language download
  useEffect(() => {
    refreshNewsWhenStale();
    void translateNews();
    const timer = window.setInterval(() => {
      if (useNewsStatus.getState().translation !== "ready") void translateNews();
    }, TRANSLATION_CHECK_MS);
    return () => window.clearInterval(timer);
  }, []);

  const ranked = rankNews(news.items, topic, now);
  const sources = [...new Set(ranked.map((item) => item.source))];
  const chosenSource = sources.includes(source) ? source : ALL;
  const fromSource = ranked.filter((item) => chosenSource === ALL || item.source === chosenSource);
  const categories = categoryCounts(fromSource);
  const chosenCategory = categories.some(({ category }) => category.id === categoryId)
    ? categoryId
    : ALL;
  const found = fromSource.filter(
    (item) => chosenCategory === ALL || categoryOf(item).id === chosenCategory,
  );
  const shown = amount === "top" ? topFifth(found) : found;
  const failed = news.sources.filter((entry) => !entry.ok);
  const read = new Set(readIds);
  const isFirstLoad = isLoading || news.askedAt === 0;
  const open = (item: NewsItem | null) => {
    setOpenId(item?.id ?? null);
    if (item && !read.has(item.id))
      setReadIds((before) => [item.id, ...before].slice(0, KEPT_READ));
  };

  return (
    <div className="@container flex min-h-0 min-w-0 flex-1 flex-col bg-background">
      <div className="grid gap-2 border-b px-4 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <ToggleGroup
            aria-label="Chủ đề"
            value={[topic]}
            onValueChange={([next]) => next && setTopic(next as Topic)}
          >
            {TOPICS.map(({ value, label }) => (
              <ToggleGroupItem key={value} value={value}>
                {label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          <ToggleGroup
            aria-label="Số lượng tin"
            value={[amount]}
            onValueChange={([next]) => next && setAmount(next as "top" | "all")}
          >
            {AMOUNTS.map(({ value, label }) => (
              <ToggleGroupItem key={value} value={value}>
                {label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          <div className="ms-auto flex items-center gap-1">
            <Select value={chosenSource} onValueChange={(next) => setSource(next ?? ALL)}>
              <SelectTrigger size="sm" className="w-40" aria-label="Nguồn tin">
                <SelectValue>
                  {(value: string) => (value === ALL ? "Mọi nguồn" : sourceLabel(value))}
                </SelectValue>
              </SelectTrigger>
              <SelectPopup>
                <SelectItem value={ALL}>Mọi nguồn</SelectItem>
                {sources.map((id) => (
                  <SelectItem key={id} value={id}>
                    {sourceLabel(id)}
                  </SelectItem>
                ))}
              </SelectPopup>
            </Select>
            <Button
              size="icon-sm"
              variant="ghost"
              aria-label="Tải tin mới"
              disabled={isLoading}
              onClick={() => void refreshNews()}
            >
              <RefreshCwIcon className={cn(isLoading && "motion-safe:animate-spin")} />
            </Button>
          </div>
        </div>
        <ToggleGroup
          aria-label="Loại tin"
          variant="pill"
          size="xs"
          className="flex-wrap"
          value={[chosenCategory]}
          onValueChange={([next]) => next && setCategoryId(next)}
        >
          <ToggleGroupItem value={ALL}>Tất cả loại {fromSource.length}</ToggleGroupItem>
          {categories.map(({ category, count }) => (
            <ToggleGroupItem key={category.id} value={category.id}>
              {category.label} {count}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>
      <div className="scrollbar-gutter-both min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto grid max-w-5xl gap-3 px-2 py-4">
          <TranslationNotice />
          {news.askedAt > 0 ? (
            <p className="text-muted-foreground text-xs tabular-nums" role="status">
              {isLoading
                ? "Đang tải tin mới…"
                : `${shown.length} trong ${found.length} tin của 3 ngày qua. Cập nhật ${agoText(news.askedAt, now)}, tự làm mới mỗi giờ.`}
              {failed.length > 0
                ? ` Không đọc được: ${failed.map(({ id }) => sourceLabel(id)).join(", ")}.`
                : ""}
            </p>
          ) : null}
          {shown.length > 0 ? (
            <ol className="grid gap-3 @3xl:grid-cols-2">
              {shown.map((item) => (
                <li key={item.id}>
                  <NewsCard
                    item={item}
                    vietnamese={vietnamese[item.id]}
                    now={now}
                    isRead={read.has(item.id)}
                    onOpen={() => open(item)}
                  />
                </li>
              ))}
            </ol>
          ) : (
            <PageEmptyState
              className="py-16"
              icon={<NewspaperIcon />}
              title={isFirstLoad ? "Đang tải tin" : "Chưa có tin"}
              description={
                isFirstLoad
                  ? "Lần đầu mất vài giây."
                  : "Không có tin nào trong 3 ngày qua. Bấm nút tải lại để thử tiếp."
              }
            />
          )}
          <p className="text-muted-foreground text-xs">
            Đọc từ:{" "}
            {NEWS_SOURCES.map(({ id, label, home }, index) => (
              <span key={id}>
                {index > 0 ? ", " : ""}
                <a className="underline" href={home} target="_blank" rel="noreferrer noopener">
                  {label}
                </a>
              </span>
            ))}
            . Nổi bật chấm theo lượt tương tác, mức liên quan và độ mới.
          </p>
        </div>
      </div>
      <NewsDialog items={shown} openId={openId} vietnamese={vietnamese} now={now} onOpen={open} />
    </div>
  );
}
