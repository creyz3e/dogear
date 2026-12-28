import type { Work } from "./work";

const trim = (s: string) => s.replace(/\s+/g, " ").trim();

/** "鬼滅の刃 | Demon Slayer: Kimetsu no Yaiba (Anime & Manga)" becomes "Demon Slayer: Kimetsu no Yaiba". */
export function shortFandom(tag: string) {
  const name = tag.split(" | ").at(-1)!
    .replace(/\s*\([^()]*\)\s*$/, "")
    .replace(/ - (All Media Types|Fandom|Related Fandoms|[^-]*\b[A-Z]\. ?[^-]*|[A-Z][\w.'’-]+ [A-Z][\w.'’-]+( & [^-]+)?)$/, "");
  return trim(name) || trim(tag);
}
/** "Vaggi | Vaggie (Hazbin Hotel)/Charlie Magne | Morningstar" becomes "Vaggi / Charlie Magne". */
export const shortShip = (tag: string) =>
  tag.split("/").map((who) => trim(who.split(" | ")[0]!.replace(/\s*\([^()]*\)/g, ""))).filter(Boolean).join(" / ");
export function shortTag(tag: string) {
  const au = /^Alternate Universe - (.+)$/i.exec(tag)?.[1];
  if (!au) return trim(tag);
  return /divergen/i.test(au) || /\bAU\b/.test(au) ? trim(au) : `${trim(au)} AU`;
}

/** Tags that say something about the author or the post, not the story. */
const CHATTER = /\b(beta|author|tags?|sorry|english|first (fic|work|fanfic|time writing)|my (first|other)|posting|updates?|word count|translation|podfic|fanart|crosspost|wattpad|tumblr|prompt|written|writing|i'm|i am|i don't|bookmark|read)\b|^(i|one[- ]?shot|wip|work in progress|short|long|other|fanfiction|fanfic|complete|completed|not|please)\b/i;
const SPICY = /\b(sex|sexual|smut|porn|pwp|explicit|anal|oral|blow ?jobs?|hand ?jobs?|fingering|rimming|knot(ting)?|kink|bdsm|dom|sub|bondage|dirty talk|orgasm|come|cum|creampie|masturbation|breeding|praise kink|vaginal|penis|cock|nipple|threesome|edging|overstimulation|spanking|nsfw|mpreg|heat|rut|non-?con|dub-?con|rape|top|bottom|virgin(ity)?|erotic|size difference|spit|toys?)\b/i;

export interface Ranked { name: string; stories: number }
export interface Period { from: number; to: number }
export interface Item { id: string; title: string; words: number; fandoms: string[]; at: number }
export interface Stats {
  stories: number;
  words: number;
  /** True when some of the stories were only opened, according to the AO3 history. */
  opened: boolean;
  fandoms: Ranked[];
  ships: Ranked[];
  tropes: Ranked[];
  longest: Item | null;
  items: Item[];
  type: ReaderType;
}
export interface ReaderType { name: string; why: string }

function rank(lists: string[][], hidden: Set<string>): Ranked[] {
  const all = new Map<string, Ranked>();
  for (const names of lists) {
    for (const [key, name] of new Map(names.map((n) => [n.toLowerCase(), n]))) {
      if (!name || hidden.has(key)) continue;
      const entry = all.get(key) ?? { name, stories: 0 };
      entry.stories++;
      all.set(key, entry);
    }
  }
  return [...all.values()].sort((a, b) => b.stories - a.stories || a.name.localeCompare(b.name));
}

export interface Options { history: boolean; hidden: string[]; spicy: boolean }

export function getStats(works: Work[], { from, to }: Period, { history, hidden, spicy }: Options): Stats {
  const within = (at: number) => at >= from && at < to;
  const off = new Set(hidden.map((h) => h.toLowerCase()));
  let opened = false;
  const times: number[] = [];
  const picked = works.flatMap((work) => {
    const reads = work.reads.filter((r) => within(r.at));
    if (reads.length) {
      times.push(...reads.map((r) => r.at));
      return [{ work, words: reads.reduce((sum, r) => sum + r.words, 0), at: reads.at(-1)!.at }];
    }
    if (!history || !work.opened || !within(work.opened)) return [];
    opened = true;
    return [{ work, words: work.words, at: work.opened }];
  });
  const fandoms = rank(picked.map((p) => p.work.fandoms.map(shortFandom)), off);
  const ships = rank(picked.map((p) => p.work.ships.filter((s) => s.includes("/")).map(shortShip)), off);
  const tropes = rank(
    picked.map((p) => p.work.tags.map(shortTag).filter((t) => t.length <= 40 && !CHATTER.test(t) && (spicy || !SPICY.test(t)))),
    off,
  );
  const items = picked
    .map(({ work, words, at }) => ({ id: work.id, title: work.title, words, fandoms: work.fandoms.map(shortFandom), at }))
    .sort((a, b) => a.at - b.at);
  const words = items.reduce((sum, i) => sum + i.words, 0);
  const longest = items.reduce<Item | null>((best, i) => (!best || i.words > best.words ? i : best), null);
  return {
    stories: items.length, words, opened, fandoms, ships, tropes, longest, items,
    type: readerType(items.length, words, fandoms, tropes, times),
  };
}

export function readerType(stories: number, words: number, fandoms: Ranked[], tropes: Ranked[], times: number[]): ReaderType {
  const late = times.filter((t) => { const h = new Date(t).getHours(); return h >= 23 || h < 5; }).length;
  const top = fandoms[0];
  const average = stories ? words / stories : 0;
  if (stories < 3) return { name: "The New Chapter", why: "The first stories of many" };
  if (times.length >= 5 && late / times.length >= 0.4) return { name: "The 3 AM Reader", why: "Just one more chapter, every night" };
  if (average >= 60_000) return { name: "The Marathoner", why: "If it's under 50k, it's a snack" };
  if (top && stories >= 5 && top.stories / stories >= 0.7) return { name: "The Loyalist", why: `Here for ${top.name}, always` };
  if (/slow burn/i.test(tropes[0]?.name ?? "")) return { name: "The Patient One", why: "Will wait 200k words for one kiss" };
  if (/hurt|angst|whump/i.test(tropes[0]?.name ?? "")) return { name: "The Beautiful Sufferer", why: "Reads it because it hurts" };
  if (/fluff|soft|domestic/i.test(tropes[0]?.name ?? "")) return { name: "The Soft Heart", why: "Everyone gets a blanket and a hug" };
  if (fandoms.length >= 6 && fandoms.length / stories >= 0.4) return { name: "The Wanderer", why: `At home in ${fandoms.length} fandoms` };
  if (average < 6_000) return { name: "The One-Shot Wonder", why: "Many worlds, one sitting each" };
  return { name: "The Devoted", why: "Shows up for the story, every time" };
}

export function shortNumber(n: number) {
  if (n < 10_000) return n.toLocaleString("en-US");
  if (n < 999_500) return `${Math.round(n / 1000)}k`;
  return `${(n / 1e6).toFixed(n < 99.95e6 ? 1 : 0).replace(/\.0$/, "")}M`;
}

/** Common word counts of the English editions. */
const BOOKS: [string, number][] = [["War and Peace", 587_000], ["Pride and Prejudice", 122_000], ["The Great Gatsby", 47_000]];
export function compare(words: number): string {
  const book = BOOKS.find(([, length]) => words >= length);
  if (!book) return "";
  const times = words / book[1];
  if (times < 1.3) return `That's all of ${book[0]}`;
  return `That's ${book[0]}, ${times < 1.75 ? "one and a half" : times < 2.5 ? "2" : Math.round(times).toLocaleString("en-US")} times`;
}

export const yearOf = (year: number): Period => ({ from: new Date(year, 0, 1).getTime(), to: new Date(year + 1, 0, 1).getTime() });
export const monthOf = (year: number, month: number): Period =>
  ({ from: new Date(year, month, 1).getTime(), to: new Date(year, month + 1, 1).getTime() });
