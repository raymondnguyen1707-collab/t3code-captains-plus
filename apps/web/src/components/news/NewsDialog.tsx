/* oxlint-disable t3code/no-untranslated-copy -- This belongs to a personal fork and is Vietnamese by design. */
import { ArrowUpRightIcon, ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { useEffect, useState } from "react";

import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import {
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
} from "../ui/dialog";
import { Skeleton } from "../ui/skeleton";
import { agoText, categoryOf, type NewsItem, publisherOf } from "./news.logic";
import { sourceLabel } from "./newsSources";
import { cachedArticle, type NewsArticle, readArticle, type Vietnamese } from "./newsStore";

const date = new Intl.DateTimeFormat("vi-VN", { dateStyle: "full", timeStyle: "short" });

function useArticle(item: NewsItem): NewsArticle | "loading" | "failed" {
  const [article, setArticle] = useState<NewsArticle | "loading" | "failed">(
    () => cachedArticle(item) ?? "loading",
  );
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- reads an outside page for the opened item; the dialog body is keyed by item
  useEffect(() => {
    let isCurrent = true;
    readArticle(item).then(
      (read) => isCurrent && setArticle(read),
      () => isCurrent && setArticle("failed"),
    );
    return () => {
      isCurrent = false;
    };
  }, [item]);
  return article;
}

const Link = ({ href, children }: { readonly href: string; readonly children: string }) => (
  <a
    className="wrap-anywhere text-info-foreground underline underline-offset-2"
    href={href}
    target="_blank"
    rel="noreferrer noopener"
  >
    {children}
  </a>
);

function Summary(props: {
  readonly item: NewsItem;
  readonly article: NewsArticle | "loading" | "failed";
  readonly feedSummary: string;
  readonly isOriginal: boolean;
}) {
  const { article } = props;
  if (article === "loading")
    return (
      <div className="grid gap-2" role="status" aria-label="Đang đọc bài gốc">
        {[0, 1, 2, 3].map((line) => (
          <Skeleton key={line} className="h-4 w-full" />
        ))}
      </div>
    );
  const text =
    article === "failed"
      ? null
      : props.isOriginal
        ? article.original
        : (article.vietnamese ?? article.original);
  const lead = text?.description || props.feedSummary;
  if (!lead && !text?.points.length)
    return (
      <p className="text-muted-foreground text-sm">
        {props.item.source === "x"
          ? "Bài đăng ngắn, toàn bộ nội dung nằm ở tiêu đề phía trên."
          : "Trang này không cho đọc tự động. Mở bài gốc để xem."}
      </p>
    );
  return (
    <div className="grid gap-3 text-sm leading-relaxed">
      {lead ? <p className="font-medium">{lead}</p> : null}
      {text?.points.length ? (
        <ul className="grid list-disc gap-2 ps-5 marker:text-muted-foreground">
          {text.points.map((point) => (
            <li key={point}>{point}</li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function Body(props: {
  readonly item: NewsItem;
  readonly vietnamese: Vietnamese[string] | undefined;
  readonly now: number;
  readonly onMove: (step: 1 | -1) => void;
  readonly canMove: { readonly back: boolean; readonly forward: boolean };
}) {
  const { item, vietnamese } = props;
  const [isOriginal, setIsOriginal] = useState(false);
  const article = useArticle(item);
  const publisher = publisherOf(item, sourceLabel(item.source));
  const read = typeof article === "string" ? null : article.original;
  const showsOriginal = isOriginal || vietnamese === undefined;
  const facts = [
    ["Nguồn", read?.site && publisher.via !== "X" ? read.site : publisher.name],
    ["Tác giả", item.source === "x" ? item.author : (read?.author ?? null)],
    ["Đăng lúc", `${date.format(item.at)} (${agoText(item.at, props.now)})`],
    ["Tìm thấy qua", publisher.via],
    ["Tương tác", item.engagementText],
  ].filter((fact): fact is [string, string] => Boolean(fact[1]));
  return (
    <>
      <DialogHeader>
        <span className="flex flex-wrap items-center gap-2 pe-8 text-muted-foreground text-xs">
          <Badge variant="info">{categoryOf(item).label}</Badge>
          {publisher.name}
        </span>
        <DialogTitle>{showsOriginal ? item.title : vietnamese.title}</DialogTitle>
        {showsOriginal ? null : <DialogDescription>{item.title}</DialogDescription>}
      </DialogHeader>
      <DialogPanel>
        <section className="grid gap-2" aria-label="Tóm tắt">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-semibold text-sm">Tóm tắt</h3>
            {vietnamese ? (
              <Button size="xs" variant="ghost" onClick={() => setIsOriginal(!isOriginal)}>
                {isOriginal ? "Xem tiếng Việt" : "Xem tiếng Anh"}
              </Button>
            ) : null}
          </div>
          <Summary
            item={item}
            article={article}
            feedSummary={showsOriginal ? item.summary : vietnamese.summary}
            isOriginal={showsOriginal}
          />
        </section>
        <section className="grid gap-2 border-t pt-4" aria-label="Trích nguồn">
          <h3 className="font-semibold text-sm">Trích nguồn</h3>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
            {facts.map(([name, value]) => (
              <div key={name} className="contents">
                <dt className="text-muted-foreground">{name}</dt>
                <dd className="wrap-anywhere">{value}</dd>
              </div>
            ))}
            <dt className="text-muted-foreground">Link gốc</dt>
            <dd>
              <Link href={item.url}>{item.url}</Link>
            </dd>
            {item.discussion && item.discussion !== item.url ? (
              <>
                <dt className="text-muted-foreground">Thảo luận</dt>
                <dd>
                  <Link href={item.discussion}>{item.discussion}</Link>
                </dd>
              </>
            ) : null}
          </dl>
          <p className="text-muted-foreground text-xs">
            Tóm tắt lấy từ phần mở đầu của bài gốc, máy dịch tự động. Kiểm lại bài gốc trước khi
            dùng số liệu.
          </p>
        </section>
      </DialogPanel>
      <DialogFooter>
        <Button
          className="sm:me-auto"
          variant="outline"
          disabled={!props.canMove.back}
          onClick={() => props.onMove(-1)}
        >
          <ChevronLeftIcon />
          Tin trước
        </Button>
        <Button variant="outline" disabled={!props.canMove.forward} onClick={() => props.onMove(1)}>
          Tin sau
          <ChevronRightIcon />
        </Button>
        <Button render={<a href={item.url} target="_blank" rel="noreferrer noopener" />}>
          Mở bài gốc
          <ArrowUpRightIcon />
        </Button>
      </DialogFooter>
    </>
  );
}

/** One story: what it says in Vietnamese, and exactly where it comes from. */
export function NewsDialog(props: {
  readonly items: ReadonlyArray<NewsItem>;
  readonly openId: string | null;
  readonly vietnamese: Vietnamese;
  readonly now: number;
  readonly onOpen: (item: NewsItem | null) => void;
}) {
  const index = props.items.findIndex((item) => item.id === props.openId);
  const item = props.items[index];
  return (
    <Dialog open={item !== undefined} onOpenChange={(open) => !open && props.onOpen(null)}>
      <DialogPopup className="sm:max-w-2xl">
        {item ? (
          <Body
            key={item.id}
            item={item}
            vietnamese={props.vietnamese[item.id]}
            now={props.now}
            canMove={{ back: index > 0, forward: index < props.items.length - 1 }}
            onMove={(step) => props.onOpen(props.items[index + step] ?? null)}
          />
        ) : null}
      </DialogPopup>
    </Dialog>
  );
}
