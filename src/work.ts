/** What Dogear remembers about one story. */
export interface Work {
  id: string;
  title: string;
  authors: string[];
  fandoms: string[];
  ships: string[];
  tags: string[];
  rating: string;
  words: number;
  /** Chapters posted when Dogear last saw the story. */
  posted: number;
  /** Chapters planned, or null when the author hasn't said ("5/?"). */
  planned: number | null;
  state: State;
  /** Chapters posted when the reader finished or caught up. */
  readTo: number;
  place: Place | null;
  /** One entry each time the story was finished. */
  reads: Read[];
  /** Last visit according to the reader's AO3 history. Opening isn't finishing. */
  opened: number | null;
  /** The reader's own words about the story. Never shown on the card. */
  note: string;
  /** The reader said no when asked if kudos meant they'd read it. */
  kudosAsked: boolean;
  updatedAt: number;
}
export const NOTE_MAX = 500;
export type State = "new" | "reading" | "finished" | "skip";
export interface Read { at: number; words: number }
export interface Place {
  chapter: number;
  chapterId: string | null;
  /** Paragraph number inside the chapter, and how far down it the reader was (0 to 1). */
  para: number;
  part: number;
  /** The paragraph's first words, used to find it again after an edit. */
  text: string;
  /** How much of the posted story is behind the reader (0 to 1). */
  done: number;
  at: number;
}

/** What a page says about a story, before the reader does anything. */
export type Facts = Pick<Work, "id" | "title" | "authors" | "fandoms" | "ships" | "tags" | "rating" | "words" | "posted" | "planned">;

export const isWorkId = (id: unknown): id is string => typeof id === "string" && /^\d{1,12}$/.test(id);

export const startWork = (facts: Facts): Work =>
  ({ ...facts, state: "new", readTo: 0, place: null, reads: [], opened: null, note: "", kudosAsked: false, updatedAt: Date.now() });

/** True when nothing worth keeping is left. */
export const isBlank = (w: Work) => w.state === "new" && !w.opened && !w.note && !w.kudosAsked;
/** Takes the newest details from a page and keeps the reader's own data. */
export const refresh = (work: Work, facts: Facts): Work => ({ ...work, ...facts });

export const isComplete = (w: Pick<Work, "posted" | "planned">) => w.planned !== null && w.posted >= w.planned;
export const newChapters = (w: Work, posted = w.posted) =>
  w.state === "finished" && w.readTo > 0 ? Math.max(0, posted - w.readTo) : 0;

/** Counts the story as finished now. New chapters of a story already read add only their own words. */
export function finish(work: Work, at = Date.now()): Work {
  const more = newChapters(work) > 0 || (work.state === "reading" && work.readTo > 0 && work.posted > work.readTo);
  const counted = more ? work.reads.reduce((sum, r) => sum + r.words, 0) : 0;
  const words = Math.max(0, work.words - counted);
  return { ...work, state: "finished", readTo: work.posted, place: null, reads: [...work.reads, { at, words }], updatedAt: at };
}

/** Finished some time in the past. Without a date it can't land in the wrong year on the card. */
export const finishedBefore = (work: Work): Work =>
  ({ ...work, state: "finished", readTo: work.posted, place: null, updatedAt: Date.now() });

const str = (v: unknown, max = 300) => (typeof v === "string" ? v.slice(0, max) : "");
const list = (v: unknown, max = 40) => (Array.isArray(v) ? v.map((x) => str(x, 200)).filter(Boolean).slice(0, max) : []);
const num = (v: unknown, low = 0, high = 1e12) => (typeof v === "number" && Number.isFinite(v) ? Math.min(high, Math.max(low, v)) : low);

/** Makes a safe Work out of anything, such as a backup file made by an older version. */
export function cleanWork(raw: unknown): Work {
  const w = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const p = w.place && typeof w.place === "object" ? (w.place as Record<string, unknown>) : null;
  return {
    id: str(w.id, 12),
    title: str(w.title),
    authors: list(w.authors),
    fandoms: list(w.fandoms),
    ships: list(w.ships),
    tags: list(w.tags),
    rating: str(w.rating, 60),
    words: Math.round(num(w.words, 0, 1e9)),
    posted: Math.round(num(w.posted, 1, 1e5)),
    planned: typeof w.planned === "number" ? Math.round(num(w.planned, 1, 1e5)) : null,
    state: (["new", "reading", "finished", "skip"] as const).find((s) => s === w.state) ?? "new",
    readTo: Math.round(num(w.readTo, 0, 1e5)),
    place: p && {
      chapter: Math.round(num(p.chapter, 1, 1e5)),
      chapterId: isWorkId(p.chapterId) ? p.chapterId : null,
      para: Math.round(num(p.para, 0, 1e6)),
      part: num(p.part, 0, 1),
      text: str(p.text, 90),
      done: num(p.done, 0, 1),
      at: num(p.at, 0, 1e14),
    },
    reads: (Array.isArray(w.reads) ? w.reads : [])
      .filter((r): r is Read => !!r && typeof r === "object" && Number.isFinite((r as Read).at))
      .map((r) => ({ at: num(r.at, 0, 1e14), words: Math.round(num(r.words, 0, 1e9)) })),
    opened: typeof w.opened === "number" ? num(w.opened, 0, 1e14) : null,
    note: str(w.note, NOTE_MAX).trim(),
    kudosAsked: w.kudosAsked === true,
    updatedAt: num(w.updatedAt, 0, 1e14),
  };
}

const MONTHS = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");
/** A date the way AO3 writes it, without the year when it's this year. */
export function day(at: number, now = Date.now()) {
  const d = new Date(at), year = d.getFullYear();
  return `${d.getDate()} ${MONTHS[d.getMonth()]}${year === new Date(now).getFullYear() ? "" : ` ${year}`}`;
}
export const count = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;

/** The link that opens a story where the reader stopped. */
export function resumeUrl(w: Pick<Work, "id" | "place">) {
  const base = `https://archiveofourown.org/works/${w.id}`;
  if (!w.place) return base;
  return `${base}${w.place.chapterId ? `/chapters/${w.place.chapterId}` : ""}#dogear`;
}
