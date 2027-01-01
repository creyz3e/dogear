import { describe, expect, test } from "vitest";
import { readChapters, readVisit, workIdIn } from "../../src/page";
import { compare, getStats, shortFandom, shortNumber, shortShip, shortTag, yearOf } from "../../src/stats";
import { shelve } from "../../src/card";
import { makeBackup, mergeWorks, readBackup } from "../../src/store";
import { cleanWork, finish, newChapters, startWork, type Facts, type Work } from "../../src/work";

const facts = (more: Partial<Facts> = {}): Facts => ({
  id: "1", title: "T", authors: [], fandoms: ["Good Omens (TV)"], ships: ["A/B"], tags: ["Slow Burn"], rating: "", words: 1000, posted: 1, planned: 1, ...more,
});
const JUNE = new Date(2026, 5, 1).getTime();
const all = { history: true, hidden: [], spicy: false };

describe("reading a page", () => {
  test("chapters", () => {
    expect(readChapters("5/?")).toEqual({ posted: 5, planned: null });
    expect(readChapters("1,204/1,300")).toEqual({ posted: 1204, planned: 1300 });
  });
  test("story ids", () => {
    expect(workIdIn("/works/123/chapters/9")).toBe("123");
    expect(workIdIn("/collections/yule/works/55")).toBe("55");
    expect(workIdIn("/works/search?x=1")).toBeNull();
    expect(workIdIn("/tags/a/works")).toBeNull();
  });
  test("visit dates", () => {
    expect(new Date(readVisit("Last visited: 03 Mar 2025 (Latest version.) Visited 4 times")!).toDateString()).toBe("Mon Mar 03 2025");
    expect(readVisit("Last visited: about 5 hours (Latest version.)", 1e9)).toBe(1e9 - 5 * 36e5);
    expect(readVisit("Last visited: 3 days", 1e9)).toBe(1e9 - 3 * 864e5);
    expect(readVisit("Last visited: less than a minute", 1e9)).toBe(1e9 - 6e4);
    expect(readVisit("nothing")).toBeNull();
  });
});

describe("finishing", () => {
  test("new chapters add only their own words", () => {
    let w = finish(startWork(facts({ words: 5000, posted: 5, planned: null })), JUNE);
    expect(newChapters(w, 7)).toBe(2);
    w = finish({ ...w, state: "reading", words: 8000, posted: 7 }, JUNE + 1);
    expect(w.reads.map((r) => r.words)).toEqual([5000, 3000]);
    expect(newChapters(w)).toBe(0);
  });
  test("a reread counts all the words again", () => {
    expect(finish(finish(startWork(facts()), JUNE), JUNE + 1).reads.map((r) => r.words)).toEqual([1000, 1000]);
  });
});

describe("notes", () => {
  test("a backup keeps the note, and an empty copy doesn't wipe it", () => {
    const mine = { ...startWork(facts()), note: "Loved it", updatedAt: 1 };
    expect(readBackup(makeBackup([mine]))[0]!.note).toBe("Loved it");
    expect(mergeWorks([mine], [{ ...mine, note: "", updatedAt: 2 }])[0]!.note).toBe("Loved it");
    expect(mergeWorks([mine], [{ ...mine, note: "Newer", updatedAt: 2 }])[0]!.note).toBe("Newer");
  });
  test("stories saved by an older version still load", () => {
    expect(cleanWork({ id: "1", title: "T", state: "finished" })).toMatchObject({ note: "", kudosAsked: false });
    expect(cleanWork({ id: "1", note: "x".repeat(900) }).note).toHaveLength(500);
  });
});

describe("the card's numbers", () => {
  const works: Work[] = [
    finish(startWork(facts()), JUNE),
    finish(finish(startWork(facts({ id: "2", words: 500, fandoms: ["Harry Potter - J. K. Rowling"] })), JUNE), JUNE + 9),
    { ...startWork(facts({ id: "3", words: 70 })), opened: JUNE },
    finish(startWork(facts({ id: "4" })), new Date(2025, 11, 31).getTime()),
  ];
  test("a year holds only its own reading, and a reread is one story", () => {
    const s = getStats(works, yearOf(2026), all);
    expect([s.stories, s.words, s.opened]).toEqual([3, 2070, true]);
    const finished = getStats(works, yearOf(2026), { ...all, history: false });
    expect([finished.stories, finished.opened]).toEqual([2, false]);
  });
  test("a hidden fandom gives its place to the next one", () => {
    expect(getStats(works, yearOf(2026), { ...all, hidden: ["good omens"] }).fandoms.map((f) => f.name)).toEqual(["Harry Potter"]);
  });
  test("explicit and chatty tags stay off", () => {
    const w = finish(startWork(facts({ tags: ["Smut", "No Beta We Die Like Men", "Found Family"] })), JUNE);
    expect(getStats([w], yearOf(2026), all).tropes.map((t) => t.name)).toEqual(["Found Family"]);
    expect(getStats([w], yearOf(2026), { ...all, spicy: true }).tropes).toHaveLength(2);
  });
  test("names people would say out loud", () => {
    expect(shortFandom("鬼滅の刃 | Demon Slayer: Kimetsu no Yaiba (Anime & Manga)")).toBe("Demon Slayer: Kimetsu no Yaiba");
    expect(shortFandom("Harry Potter - J. K. Rowling")).toBe("Harry Potter");
    expect(shortFandom("Percy Jackson and the Olympians - Rick Riordan")).toBe("Percy Jackson and the Olympians");
    expect(shortFandom("Marvel Cinematic Universe")).toBe("Marvel Cinematic Universe");
    expect(shortFandom("Star Wars - All Media Types")).toBe("Star Wars");
    expect(shortShip("Vaggi | Vaggie (Hazbin Hotel)/Charlie Magne | Morningstar")).toBe("Vaggi / Charlie Magne");
    expect(shortTag("Alternate Universe - Coffee Shops & Cafés")).toBe("Coffee Shops & Cafés AU");
    expect(shortTag("Alternate Universe - Canon Divergence")).toBe("Canon Divergence");
  });
  test("numbers", () => {
    expect([9999, 84120, 999_600, 3_420_000, 12_000_000].map(shortNumber)).toEqual(["9,999", "84k", "1M", "3.4M", "12M"]);
    expect(compare(600_000)).toBe("That's all of War and Peace");
    expect(compare(3_400_000)).toBe("That's War and Peace, 6 times");
    expect(compare(78_000)).toBe("That's The Great Gatsby, 1.5 times");
    expect(compare(100)).toBe("");
  });
  test("every story gets a book, from 1 to 5,000", () => {
    for (const n of [1, 3, 200, 5000]) {
      const items = Array.from({ length: n }, (_, i) => ({ id: String(i), words: (i % 90) * 1000, fandoms: ["a"] }));
      const books = shelve(items, ["a"], 912, 2, 200);
      expect(books).toHaveLength(n);
      expect(Math.max(...books.map((b) => b.x + b.width))).toBeLessThanOrEqual(912);
    }
  });
});

describe("backups", () => {
  test("come back whole", () => {
    const w = finish(startWork(facts()), JUNE);
    expect(readBackup(makeBackup([w]))).toEqual([w]);
    expect(() => readBackup('{"app":"other","works":[]}')).toThrow();
  });
  test("merging keeps the newest copy and every finished date", () => {
    const base = startWork(facts());
    const mine = { ...finish(base, JUNE), updatedAt: 5 }, theirs = { ...finish(base, JUNE + 7), state: "skip" as const, updatedAt: 9 };
    const [merged] = mergeWorks([mine], [theirs]);
    expect(merged!.state).toBe("skip");
    expect(merged!.reads.map((r) => r.at)).toEqual([JUNE, JUNE + 7]);
  });
  test("damaged data can't break anything", () => {
    expect(cleanWork({ id: 5, words: -3, tags: "x", place: { para: NaN }, reads: [null, { at: "x" }] })).toMatchObject({ id: "", words: 0, tags: [], reads: [], place: { para: 0 } });
  });
});
