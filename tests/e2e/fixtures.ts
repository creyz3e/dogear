import { chromium, test as base, type BrowserContext, type Page, type Worker } from "@playwright/test";
import { resolve } from "node:path";
import type { Work } from "../../src/work";
import { fics, historyPage, listPage, shell, workPage, type Fic } from "./ao3";

const dist = resolve("dist");
type Pages = Record<string, string | ((url: URL) => { status?: number; headers?: Record<string, string>; body: string })>;
const fic = (id: string) => fics.find((f) => String(f.id) === id)!;

export const test = base.extend<{ context: BrowserContext; page: Page; worker: Worker; pages: Pages }>({
  /** Pages a test adds or replaces, by path. */
  pages: async ({}, use) => use({}),
  context: async ({ pages }, use) => {
    const context = await chromium.launchPersistentContext("", {
      channel: "chromium",
      viewport: { width: 1200, height: 900 },
      args: [`--disable-extensions-except=${dist}`, `--load-extension=${dist}`],
    });
    await context.route("https://archiveofourown.org/**", (route) => {
      const url = new URL(route.request().url());
      const own = pages[url.pathname];
      const html = (body: string) => route.fulfill({ body, contentType: "text/html; charset=utf-8" });
      if (typeof own === "string") return html(own);
      if (own) return route.fulfill({ contentType: "text/html; charset=utf-8", ...own(url) });
      if (url.pathname === "/tags/test/works" || url.pathname === "/users/reader/bookmarks") return html(listPage(fics));
      const work = /^\/works\/(\d+)(?:\/chapters\/(\d+))?$/.exec(url.pathname);
      if (work && fic(work[1]!)) {
        const f = fic(work[1]!);
        return html(workPage(f, url.searchParams.has("view_full_work") ? "all" : work[2] ? Number(work[2]) - f.id * 100 : 1));
      }
      if (url.pathname === "/") return html(shell("<p>Home</p>", "reader"));
      return route.fulfill({ status: 404, body: "" });
    });
    await use(context);
    await context.close();
  },
  worker: async ({ context }, use) => use(context.serviceWorkers()[0] ?? (await context.waitForEvent("serviceworker"))),
  page: async ({ context, worker }, use) => {
    void worker;
    const page = await context.newPage();
    await use(page);
  },
});
export const expect = test.expect;
export const AO3 = "https://archiveofourown.org";
export { fics, historyPage, listPage, workPage, type Fic };

export const stored = async (worker: Worker, id: number) =>
  (await worker.evaluate((k) => chrome.storage.local.get(k), `work:${id}`))[`work:${id}`] as Work | undefined;
export const store = (worker: Worker, works: Partial<Work>[]) =>
  worker.evaluate((all) => chrome.storage.local.set(all), Object.fromEntries(works.map((w) => [`work:${w.id}`, w])));
export const known = (f: Fic, more: Partial<Work>): Partial<Work> => ({
  id: String(f.id), title: f.title, authors: [f.author], fandoms: [f.fandom], ships: f.ship ? [f.ship] : [], tags: f.tags ?? [], rating: "",
  words: f.words, posted: f.posted, planned: f.planned, state: "new", readTo: 0, place: null, reads: [], opened: null, updatedAt: Date.now(), ...more,
});
export const extensionUrl = (worker: Worker, path: string) => new URL(path, worker.url()).href;
/** The words at the reader's line: a quarter of the way down the window. */
export const lineText = (page: Page) => page.evaluate(() => {
  const p = [...document.querySelectorAll("#chapters .userstuff p")].find((e) => e.getBoundingClientRect().bottom > innerHeight * 0.25);
  return p?.textContent?.slice(0, 30) ?? "";
});
export const scrollToPara = (page: Page, n: number) =>
  page.evaluate((i) => {
    const p = document.querySelectorAll("#chapters .userstuff p")[i]!;
    const box = p.getBoundingClientRect();
    scrollTo(0, scrollY + box.top + box.height * 0.4 - innerHeight * 0.25);
  }, n);
