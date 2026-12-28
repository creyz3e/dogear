import type { Place } from "./work";

/** The reader's line sits this far down the window. Saving and going back use the same height. */
export const LINE = 0.25;

export interface Chapter {
  number: number;
  id: string | null;
  text: HTMLElement;
  paras: HTMLElement[];
  words: number;
}

const BLOCKS = "p,li,blockquote,pre,h1,h2,h3,h4,h5,h6,dt,dd,td,div,figure";
const wordsIn = (text: string) => text.split(/\s+/).filter(Boolean).length;
const opening = (e: Element) => (e.textContent ?? "").replace(/\s+/g, " ").trim().slice(0, 80);

/** The smallest blocks of text, in order. Some stories put everything in one block, and that works too. */
function paragraphs(text: HTMLElement): HTMLElement[] {
  const found = [...text.querySelectorAll<HTMLElement>(BLOCKS)].filter(
    (e) => !e.classList.contains("landmark") && !e.querySelector(BLOCKS) && e.textContent?.trim(),
  );
  return found.length ? found : [text];
}

export function readChaptersOnPage(doc: Document): Chapter[] {
  const make = (text: HTMLElement, number: number, id: string | null): Chapter => {
    const paras = paragraphs(text);
    return { number, id, text, paras, words: wordsIn(text.textContent ?? "") };
  };
  const boxes = [...doc.querySelectorAll<HTMLElement>('#chapters > .chapter[id^="chapter-"]')];
  if (!boxes.length) {
    const text = doc.querySelector<HTMLElement>("#chapters > .userstuff");
    return text ? [make(text, 1, null)] : [];
  }
  return boxes.flatMap((box) => {
    const text = box.querySelector<HTMLElement>(":scope > .userstuff");
    const link = box.querySelector('h3.title a[href*="/chapters/"]')?.getAttribute("href") ?? "";
    return text ? [make(text, Number(box.id.slice(8)) || 1, /\/chapters\/(\d+)/.exec(link)?.[1] ?? null)] : [];
  });
}

/** Where the reader's line is, or null when it's above the first chapter or below the last. */
export function whereAmI(chapters: Chapter[], posted: number): Place | null {
  const y = innerHeight * LINE;
  for (const chapter of chapters) {
    const box = chapter.text.getBoundingClientRect();
    if (y < box.top) return null;
    if (y > box.bottom) continue;
    // Paragraphs are in order, so the first one that ends below the line is the one being read.
    let low = 0, high = chapter.paras.length - 1;
    while (low < high) {
      const mid = (low + high) >> 1;
      if (chapter.paras[mid]!.getBoundingClientRect().bottom > y) high = mid;
      else low = mid + 1;
    }
    const at = chapter.paras[low]!.getBoundingClientRect();
    const part = at.height ? Math.min(1, Math.max(0, (y - at.top) / at.height)) : 0;
    const inChapter = Math.min(1, Math.max(0, (y - box.top) / (box.height || 1)));
    return {
      chapter: chapter.number,
      chapterId: chapter.id,
      para: low,
      part,
      text: opening(chapter.paras[low]!),
      done: Math.min(1, (chapter.number - 1 + inChapter) / Math.max(1, posted)),
      at: Date.now(),
    };
  }
  return null;
}

/** Finds the saved paragraph. If the author edited the chapter, the closest one with the same words wins. */
export function findPara(chapter: Chapter, place: Pick<Place, "para" | "text">): number {
  const last = chapter.paras.length - 1;
  const guess = Math.min(place.para, last);
  if (!place.text || opening(chapter.paras[guess]!) === place.text) return guess;
  let best = -1;
  chapter.paras.forEach((p, i) => {
    if (opening(p) === place.text && (best < 0 || Math.abs(i - guess) < Math.abs(best - guess))) best = i;
  });
  return best < 0 ? guess : best;
}

/** Puts the saved line back where it was. Returns the paragraph, or null if its chapter isn't on this page. */
export function goTo(chapters: Chapter[], place: Place): HTMLElement | null {
  const chapter = chapters.find((c) => (place.chapterId && c.id ? c.id === place.chapterId : c.number === place.chapter));
  if (!chapter) return null;
  const para = chapter.paras[findPara(chapter, place)]!;
  const box = para.getBoundingClientRect();
  scrollTo({ top: scrollY + box.top + box.height * place.part - innerHeight * LINE, behavior: "instant" });
  return para;
}

/** Seconds a reader needs before reaching the end counts as reading, not skipping there. */
export const secondsNeeded = (words: number) => Math.min(90, Math.max(4, words / 25));
export const wordsFrom = (chapter: Chapter, para: number) =>
  chapter.paras.slice(para).reduce((sum, p) => sum + wordsIn(p.textContent ?? ""), 0);
