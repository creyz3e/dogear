import { isWorkId, type Facts } from "./work";

const texts = (root: ParentNode, selector: string) =>
  [...root.querySelectorAll(selector)].map((e) => e.textContent?.trim() ?? "").filter(Boolean);
const number = (text: string | null | undefined) => Number((text ?? "").replace(/[^\d]/g, "")) || 0;

export const workIdIn = (url: string) => {
  const id = /\/works\/(\d+)(?:[/?#]|$)/.exec(url)?.[1];
  return isWorkId(id) ? id : null;
};

/** Reads "5/12" or "5/?". */
export function readChapters(text: string | null | undefined): Pick<Facts, "posted" | "planned"> {
  const [posted, planned] = (text ?? "").split("/");
  return { posted: number(posted) || 1, planned: number(planned) || null };
}

/** Reads one story in a list. Returns null for series, mystery works and deleted works. */
export function readBlurb(blurb: Element): Facts | null {
  const link = blurb.querySelector<HTMLAnchorElement>('h4.heading a[href*="/works/"]');
  const id = link && workIdIn(link.getAttribute("href") ?? "");
  if (!id) return null;
  return {
    id,
    title: link.textContent?.trim() ?? "",
    authors: texts(blurb, 'h4.heading a[rel="author"]'),
    fandoms: texts(blurb, "h5.fandoms a.tag"),
    ships: texts(blurb, "li.relationships a.tag"),
    tags: texts(blurb, "li.freeforms a.tag").slice(0, 40),
    rating: texts(blurb, ".required-tags .rating .text")[0] ?? "",
    words: number(blurb.querySelector("dl.stats dd.words")?.textContent),
    ...readChapters(blurb.querySelector("dl.stats dd.chapters")?.textContent),
  };
}

/** Reads the header of a story's own page. */
export function readWorkPage(doc: Document, id: string): Facts | null {
  const meta = doc.querySelector("dl.work.meta");
  const title = doc.querySelector("#workskin .preface h2.title");
  if (!meta || !title) return null;
  return {
    id,
    title: title.textContent?.trim() ?? "",
    authors: texts(doc, '#workskin > .preface h3.byline a[rel="author"]'),
    fandoms: texts(meta, "dd.fandom a.tag"),
    ships: texts(meta, "dd.relationship a.tag"),
    tags: texts(meta, "dd.freeform a.tag").slice(0, 40),
    rating: texts(meta, "dd.rating a.tag")[0] ?? "",
    words: number(meta.querySelector("dl.stats dd.words")?.textContent),
    ...readChapters(meta.querySelector("dl.stats dd.chapters")?.textContent),
  };
}

/** True when the logged-in reader is named in the story's list of kudos. AO3 shows only the newest names. */
export function leftKudos(doc: Document): boolean {
  const me = doc.querySelector('#greeting a[href^="/users/"]')?.getAttribute("href")?.toLowerCase();
  return !!me && /^\/users\/[^/?#]+$/.test(me)
    && [...doc.querySelectorAll("#kudos p.kudos a")].some((a) => a.getAttribute("href")?.toLowerCase() === me);
}

const UNIT: Record<string, number> = { second: 1e3, minute: 6e4, hour: 36e5, day: 864e5, month: 2592e6 };
/** AO3's history says "28 Dec 2026", or "about 5 hours" for the last 30 days. */
export function readVisit(text: string, now = Date.now()): number | null {
  const date = /(\d{1,2}) ([A-Z][a-z]{2}) (\d{4})/.exec(text);
  if (date) {
    const at = new Date(`${date[2]} ${date[1]}, ${date[3]} 12:00`).getTime();
    return Number.isNaN(at) ? null : at;
  }
  const ago = /(\d+|an?|half a) (second|minute|hour|day|month)s?/.exec(text);
  if (!ago) return null;
  return now - (Number(ago[1]) || 1) * UNIT[ago[2]!]!;
}
