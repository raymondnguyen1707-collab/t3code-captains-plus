export interface ArticleText {
  readonly description: string;
  /** The opening paragraphs, shortened. News puts the essentials first. */
  readonly points: ReadonlyArray<string>;
  readonly site: string | null;
  readonly author: string | null;
}

const SKIP =
  "nav, header, footer, aside, form, figure, figcaption, button, [role=navigation], [hidden]";
const BOILERPLATE =
  /\b(cookies?|newsletter|subscribe|sign up|sign in|log in|privacy policy|terms of (use|service)|all rights reserved|javascript|advertisement|affiliate|follow us)\b/i;
const MIN_PARAGRAPH = 60;
const POINTS = 5;
const POINT_LENGTH = 320;

const clean = (value: string | null | undefined) => (value ?? "").replace(/\s+/g, " ").trim();

/** Whole sentences up to a length, or a cut one when the first is too long. */
export function leadSentences(paragraph: string, length = POINT_LENGTH): string {
  if (paragraph.length <= length) return paragraph;
  const ends = [...paragraph.matchAll(/[.!?]["”’)]?\s+(?=[A-Z“"0-9])/g)].map(
    (match) => match.index + match[0].trimEnd().length,
  );
  const end = ends.findLast((index) => index <= length);
  return end === undefined || end < MIN_PARAGRAPH
    ? `${paragraph.slice(0, paragraph.lastIndexOf(" ", length))}…`
    : paragraph.slice(0, end);
}

/** The article in a page: the parent that holds the most running text. */
export function articleText(html: string): ArticleText {
  // A parsed document runs no scripts and loads nothing.
  const page = new DOMParser().parseFromString(html, "text/html");
  const meta = (...names: ReadonlyArray<string>) => {
    for (const name of names) {
      const content = clean(
        page
          .querySelector(`meta[property="${name}"], meta[name="${name}"]`)
          ?.getAttribute("content"),
      );
      if (content) return content;
    }
    return "";
  };
  const groups = new Map<Element, { paragraphs: string[]; size: number }>();
  for (const paragraph of page.querySelectorAll("p")) {
    const parent = paragraph.parentElement;
    const words = clean(paragraph.textContent);
    if (parent === null || words.length < MIN_PARAGRAPH || BOILERPLATE.test(words)) continue;
    if (paragraph.closest(SKIP)) continue;
    const group = groups.get(parent) ?? { paragraphs: [], size: 0 };
    group.paragraphs.push(words);
    group.size += words.length;
    groups.set(parent, group);
  }
  const best = [...groups.values()].toSorted((left, right) => right.size - left.size)[0];
  const description = meta("og:description", "description", "twitter:description");
  const opening = description.slice(0, 60).toLowerCase();
  const author = meta("author", "parsely-author", "article:author");
  return {
    description,
    points: [...new Set(best?.paragraphs ?? [])]
      .filter((words) => opening === "" || !words.toLowerCase().startsWith(opening))
      .slice(0, POINTS)
      .map((words) => leadSentences(words)),
    site: meta("og:site_name") || null,
    author: author === "" || /^(https?:|@)/.test(author) ? null : author,
  };
}
