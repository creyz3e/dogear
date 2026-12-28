import { readBlurb, readVisit } from "./page";
import { loadWorks, saveSettings, saveWorks } from "./store";
import { button, el, fold, island } from "./ui";
import { count, refresh, startWork, type Facts } from "./work";

/** AO3 allows 300 requests in 5 minutes. This uses a fifth of that, so the reader can keep browsing. */
const WAIT = 5000;
const isHistory = () => /^\/users\/[^/]+\/readings\/?$/.test(location.pathname) && !new URLSearchParams(location.search).get("show");

export interface Visit { facts: Facts; at: number }
export function readHistoryPage(doc: Document, now = Date.now()): { visits: Visit[]; more: boolean; pages: number } {
  const visits = [...doc.querySelectorAll("li.reading.blurb")].flatMap((blurb) => {
    const facts = readBlurb(blurb);
    const at = readVisit(blurb.querySelector("h4.viewed")?.textContent ?? "", now);
    return facts && at ? [{ facts, at }] : [];
  });
  const numbers = [...doc.querySelectorAll(".pagination a, .pagination .current")].map((e) => Number(e.textContent) || 0);
  return { visits, more: !!doc.querySelector('.pagination .next a, .pagination a[rel="next"]'), pages: Math.max(1, ...numbers) };
}

async function keep(visits: Visit[]) {
  const known = await loadWorks(visits.map((v) => v.facts.id));
  await saveWorks(visits.map(({ facts, at }) => {
    const work = known.get(facts.id);
    return { ...(work ? refresh(work, facts) : startWork(facts)), opened: Math.max(at, work?.opened ?? 0) };
  }));
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** Gets one page of history. Waits and tries again when AO3 asks for a break. */
async function getPage(page: number, say: (text: string) => void): Promise<Document> {
  for (let tries = 0; ; tries++) {
    const reply = await fetch(`${location.pathname}?page=${page}`, { credentials: "same-origin" });
    if (reply.ok) {
      const doc = new DOMParser().parseFromString(await reply.text(), "text/html");
      if (!doc.querySelector("ol.reading")) throw new Error("AO3 didn't send the history page. Reload this page and continue.");
      return doc;
    }
    if (reply.status !== 429 || tries >= 3) throw new Error(`AO3 is busy right now (${reply.status}). Try again in a few minutes.`);
    const seconds = Math.min(600, Number(reply.headers.get("retry-after")) || 300);
    say(`AO3 asked for a short break. Going on in ${Math.ceil(seconds / 60)} min.`);
    await sleep(seconds * 1000);
  }
}

export function startHistory() {
  if (!isHistory()) return;
  const list = document.querySelector("ol.reading");
  if (!list) return;
  const { host, box } = island("div", "import");
  const now = new Date();
  // Early in the year most readers want last year's card too.
  const year = now.getMonth() < 3 ? now.getFullYear() - 1 : now.getFullYear();
  const fade = el("input", { type: "checkbox", checked: true });
  let stop = false;
  let next = 1;
  let total = 0;

  const text = el("p", {});
  const say = (title: string, line: string) => text.replaceChildren(el("strong", {}, title), line);

  function idle(title: string, line: string, going = false) {
    say(title, line);
    const from = new Date(year, 0, 1).getTime();
    box.replaceChildren(
      fold(), text,
      ...(going
        ? [button("Continue", () => void run(limit), "main")]
        : [button(`Since January ${year}`, () => { next = 1; total = 0; void run(from); }, "main"), button("Everything", () => { next = 1; total = 0; void run(0); })]),
      ...(going ? [] : [el("label", {}, fade, "Also fade these stories in lists, since I've opened them before")]),
    );
  }
  let limit = 0;
  async function run(from: number) {
    limit = from;
    stop = false;
    await saveSettings({ fadeOpened: fade.checked });
    const bar = el("progress", { max: 1 });
    const halt = button("Stop", () => { stop = true; halt.disabled = true; });
    say("Reading your history", "Keep this tab open.");
    box.replaceChildren(fold(), text, halt, bar);
    try {
      for (; ; next++) {
        const doc = await getPage(next, (line) => say("Taking a break", line));
        const { visits, more, pages } = readHistoryPage(doc);
        const wanted = visits.filter((v) => v.at >= from);
        await keep(wanted);
        total += wanted.length;
        // AO3 lists the newest visit first, so an older one means we're done.
        const past = visits.some((v) => v.at < from);
        if (!more || past) break;
        bar.max = pages;
        bar.value = next;
        const minutes = Math.ceil(((pages - next) * (WAIT + 1000)) / 60000);
        say(`${count(total, "story", "stories")} so far`, from
          ? `Page ${next}. This stops at January ${year}. Keep this tab open.`
          : `Page ${next} of ${pages}, about ${minutes} min left. Keep this tab open.`);
        if (stop) { next++; return idle("Stopped", `${count(total, "story", "stories")} saved.`, true); }
        await sleep(WAIT);
      }
      idle("Your history is in", `${count(total, "story", "stories")} saved. Click the Dogear icon in Chrome's toolbar to see your card.`);
    } catch (error) {
      idle("Stopped early", `${count(total, "story", "stories")} saved. ${error instanceof Error ? error.message : ""}`, true);
    }
  }
  idle("Start your card with this history", "Dogear can read these pages for you, slowly. Titles, tags and word counts are saved on this computer only.");
  list.before(host);
}

/** The welcome page can't know the reader's username, so it opens AO3 with this mark and we find the way. */
export function openHistory() {
  if (location.hash !== "#dogear-history") return;
  const link = document.querySelector<HTMLAnchorElement>('#greeting a[href^="/users/"]');
  const name = /^\/users\/([^/?#]+)/.exec(link?.getAttribute("href") ?? "")?.[1];
  if (name && name !== "login") return location.replace(`/users/${name}/readings`);
  const { host, box } = island("div", "pill");
  const close = button("×", () => host.remove(), "close");
  close.setAttribute("aria-label", "Close");
  box.append(el("p", {}, el("strong", {}, "Log in to AO3 first"), "Then open your dashboard and choose History."), close);
  document.body.append(host);
}
