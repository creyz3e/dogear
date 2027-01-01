import { makeChip, makeNote } from "./chip";
import { leftKudos, readWorkPage, workIdIn } from "./page";
import { findPara, goTo, LINE, readChaptersOnPage, secondsNeeded, whereAmI, wordsFrom } from "./place";
import { loadSettings, loadWork, onChange, saveWork } from "./store";
import { button, el, fold, island } from "./ui";
import { day, finish, finishedBefore, isComplete, newChapters, refresh, resumeUrl, startWork, type Place, type Work } from "./work";

/** How long a story must be open before Dogear starts keeping the place, so a quick look leaves no trace. */
const SETTLE = 8;

export async function startReading() {
  // The id comes from the address, or from the page when AO3 opened it as /chapters/123.
  const id = workIdIn(location.pathname)
    ?? workIdIn(document.querySelector('.work.navigation a[href*="/works/"], #chapters h3.title a')?.getAttribute("href") ?? "");
  const facts = id ? readWorkPage(document, id) : null;
  const chapters = readChaptersOnPage(document);
  if (!facts || !chapters.length) return;

  // The reader may scroll while the saved data loads. A link to a spot, a reload or going back moves the page by itself.
  const visit = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
  const top = !location.hash && visit?.type === "navigate" ? scrollY : null;

  let work: Work | null = await loadWork(facts.id);
  const settings = await loadSettings();
  const last = chapters.at(-1)!;
  const hasEnd = last.number >= facts.posted;
  const update = async (edit: (w: Work) => Work) => {
    work = edit(refresh((await loadWork(facts.id)) ?? startWork(facts), facts));
    await saveWork(work);
  };

  // The button in AO3's own row of actions
  const chip = makeChip(facts, true);
  const actions = document.querySelector("ul.work.navigation.actions");
  if (actions) actions.append(el("li", {}, chip.host));

  const note = makeNote();
  document.querySelector("#workskin")?.before(note.host);

  // After the last line
  const end = hasEnd ? island("div", "end") : null;
  if (end) document.querySelector("#chapters")!.after(end.host);

  /** "You've left kudos here", while it's on the page. */
  let ask: HTMLElement | null = null;
  let seconds = 0;
  /** Where the reader came in, if they went straight to their line in the last chapter. */
  let start = 0;
  let moved = false;
  let justFinished: Work | null = null;
  let done = false;

  function draw() {
    chip.draw(work);
    note.draw(work);
    if (work?.state === "finished" || work?.state === "skip") ask?.remove();
    if (!end) return;
    const complete = isComplete(facts!);
    const read = work?.state === "finished" && !newChapters(work, facts!.posted);
    const when = work?.reads.at(-1)?.at;
    const say = (title: string, text: string, ...buttons: HTMLElement[]) =>
      end.box.replaceChildren(fold(), el("p", {}, el("strong", {}, title), text), ...buttons);
    if (read && justFinished) {
      const before = justFinished;
      say(
        complete ? "Finished" : "You're all caught up",
        complete ? `Counted in your ${new Date().getFullYear()}.` : "Lists will show when there's a new chapter.",
        button("Undo", () => { justFinished = null; done = true; work = { ...before, note: work?.note ?? "" }; void saveWork({ ...work, updatedAt: Date.now() }); draw(); }),
      );
    } else if (read) {
      say(
        `You ${complete ? "finished this" : "caught up"}${when ? ` on ${day(when)}` : " before"}`,
        "Read it again?",
        button("Count a reread", () => void markRead()),
      );
    } else {
      say("The end", complete ? "Dogear can remember you've read this one." : "This is the newest chapter.",
        button(complete ? "Mark as finished" : "Mark as caught up", () => void markRead(), "main"));
    }
  }
  async function markRead() {
    done = true;
    pill?.host.remove();
    await update((w) => { justFinished = w; return finish(w); });
    draw();
  }

  // "You stopped here"
  let pill: ReturnType<typeof island> | null = null;
  const jump = (place: Place) => {
    const para = goTo(chapters, place);
    if (!para) return void location.assign(resumeUrl({ id: facts.id, place }));
    pill?.host.remove();
    const chapter = chapters.find((c) => c.paras.includes(para))!;
    start = chapter === last ? chapter.paras.indexOf(para) : 0;
    moved = true;
    const paint = getComputedStyle(para).color;
    para.animate(
      [{ backgroundColor: "rgb(255 125 146 / .42)", color: paint }, { backgroundColor: "rgb(255 125 146 / 0)", color: paint }],
      { duration: 2600, easing: "ease-in" },
    );
  };
  const resume = work?.place ?? null;
  // Pressing "Next Chapter" at the saved chapter is reading on, not coming back, so there's nothing to offer.
  const readingOn = workIdIn(document.referrer) === facts.id && chapters[0]?.number === (resume?.chapter ?? 0) + 1;
  if (resume) {
    const here = location.hash === "#dogear";
    if (here) {
      jump(resume);
      // Fonts and pictures can still move the text while the page loads.
      const settle = () => { if (seconds < 2) goTo(chapters, resume); };
      addEventListener("load", settle, { once: true });
      void document.fonts.ready.then(settle);
      history.replaceState(history.state, "", location.pathname + location.search);
    } else if (!readingOn) {
      pill = island("div", "pill");
      pill.box.setAttribute("role", "status");
      pill.box.append(
        el("p", {},
          el("strong", {}, facts.posted > 1 ? `You stopped in chapter ${resume.chapter}` : `You stopped ${Math.round(resume.done * 100)}% of the way in`),
          el("em", {}, resume.text ? `“${resume.text}${resume.text.length >= 80 ? "…" : ""}”` : ""),
        ),
        button("Go to my line", () => jump(resume), "go"),
      );
      const close = button("×", () => { pill?.host.remove(); moved = true; }, "close");
      close.setAttribute("aria-label", "Close");
      pill.box.append(close);
      document.body.append(pill.host);
    }
  }

  // Kudos can be left only once, so they're a sign of a story read before Dogear was here
  const askAboutKudos = () => {
    if (ask || pill?.host.isConnected || work?.kudosAsked || work?.state === "finished" || work?.state === "skip") return;
    const { host, box } = island("div", "pill");
    ask = host;
    box.setAttribute("role", "status");
    const close = button("×", () => { host.remove(); void update((w) => ({ ...w, kudosAsked: true })); }, "close");
    close.setAttribute("aria-label", "No, and don't ask again for this story");
    box.append(
      el("p", {}, el("strong", {}, "You've left kudos here before"), el("em", {}, "Have you read this one?")),
      button(isComplete(facts) ? "Mark as finished" : "Mark as caught up", async () => { host.remove(); await update(finishedBefore); draw(); }, "go"),
      close,
    );
    document.body.append(host);
  };
  // Someone in the middle of a story, or turning its pages, doesn't need the question.
  if ((work?.state ?? "new") === "new" && workIdIn(document.referrer) !== facts.id && leftKudos(document)) askAboutKudos();
  const answer = document.querySelector("#kudos_message");
  if (answer) new MutationObserver(() => { if (/already left kudos/i.test(answer.textContent ?? "")) askAboutKudos(); }).observe(answer, { childList: true });

  // Keep the place while reading
  let saved = "";
  const keep = async () => {
    if (done || seconds < SETTLE || !moved) return;
    if (work?.state === "skip") return;
    const place = whereAmI(chapters, facts.posted);
    if (!place) return;
    // Passing the first lines isn't reading yet, unless the reader came back here on purpose.
    if (!work?.place && place.chapter === 1 && place.para === 0 && place.part < 0.5) return;
    const spot = `${place.chapter}:${place.para}:${place.part.toFixed(2)}`;
    if (spot === saved) return;
    saved = spot;
    await update((w) => ({
      ...w,
      place,
      state: w.state === "finished" && !newChapters(w) ? "finished" : "reading",
      updatedAt: place.at,
    }));
    chip.draw(work);
  };
  const reachedEnd = () => hasEnd && last.text.getBoundingClientRect().bottom <= innerHeight * 1.02;
  const check = async () => {
    if (done || !settings.auto || !moved || !reachedEnd()) return;
    if (work?.state === "skip" || (work?.state === "finished" && !newChapters(work, facts.posted))) return;
    if (seconds >= secondsNeeded(wordsFrom(last, start))) await markRead();
  };

  /** The saved paragraph, when the reader has stopped at it without the button, for example after a reload. */
  const backAt = () => {
    const here = resume && whereAmI(chapters, facts.posted);
    if (!here || here.chapter !== resume.chapter) return null;
    const para = findPara(chapters.find((c) => c.number === here.chapter)!, resume);
    return Math.abs(here.para - para) <= 1 ? para : null;
  };
  let timer = 0;
  const from = top ?? scrollY;
  if (!pill && Math.abs(scrollY - from) > 40) moved = true;
  addEventListener("scroll", () => {
    if (!pill?.host.isConnected && Math.abs(scrollY - from) > 40) moved = true;
    // While the pill is up the old line is safe, until the reader has clearly gone on reading without it.
    if (pill?.host.isConnected && seconds >= 30 && Math.abs(scrollY - from) > innerHeight * (1 + LINE)) {
      pill.host.remove();
      moved = true;
    }
    clearTimeout(timer);
    timer = window.setTimeout(() => {
      const back = pill?.host.isConnected ? backAt() : null;
      if (back !== null) {
        pill!.host.remove();
        start = resume!.chapter === last.number ? back : 0;
        moved = true;
      }
      void keep();
      void check();
    }, 600);
  }, { passive: true });
  setInterval(() => {
    if (document.hidden) return;
    seconds++;
    if (seconds % 3 === 0) { void keep(); void check(); }
  }, 1000);
  document.addEventListener("visibilitychange", () => { if (document.hidden) void keep(); });

  draw();
  onChange((ids) => {
    if (!ids.has(facts.id)) return;
    void loadWork(facts.id).then((w) => {
      work = w;
      if (w?.state !== "finished") justFinished = null;
      draw();
    });
  });
}
