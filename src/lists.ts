import { makeChip, makeNote } from "./chip";
import { readBlurb } from "./page";
import { loadSettings, loadWorks, onChange, saveSettings, type Look, type Settings } from "./store";
import { button, el, fold, island } from "./ui";
import { count, newChapters, type Facts, type Work } from "./work";

// The reader's note stays readable. Only what is inside a story fades. Fading the whole box would let a skin's background picture show through it.
const STYLE = `
.dogear-faded > :not(.landmark, .dogear-note) { opacity: .36; transition: opacity .15s; }
.dogear-faded:hover > :not(.landmark), .dogear-faded:focus-within > :not(.landmark), .dogear-faded.dogear-open > :not(.landmark) { opacity: 1; }
.dogear-hidden { display: none !important; }
.blurb.dogear-open { z-index: 70; }
`;

/** Which group a story falls in, or null when it should look normal. */
export function groupOf(work: Work | null, facts: Facts): "finished" | "skipped" | "opened" | null {
  if (!work) return null;
  if (work.state === "skip") return "skipped";
  if (work.state === "finished") return newChapters(work, facts.posted) ? null : "finished";
  return work.state === "new" && work.opened ? "opened" : null;
}

export async function startLists() {
  const items = [...document.querySelectorAll("li.blurb")].flatMap((blurb) => {
    const facts = readBlurb(blurb);
    const heading = blurb.querySelector("h4.heading");
    if (!facts || !heading) return [];
    const chip = makeChip(facts);
    heading.append(chip.host);
    const note = makeNote();
    (blurb.querySelector(":scope > .header") ?? heading).after(note.host);
    return [{ blurb, facts, chip, note, group: null as ReturnType<typeof groupOf> }];
  });
  if (!items.length) return;
  document.head.append(el("style", { textContent: STYLE }));

  // On someone's own lists (history, bookmarks) and in a series, hiding things would be confusing.
  const tidy = !/^\/(users|series)\//.test(location.pathname);
  const { host, box } = island("div", "bar");
  let settings: Settings = await loadSettings();
  let works = new Map<string, Work>();
  let peek = false;

  function draw() {
    const n = { finished: 0, skipped: 0, opened: 0 };
    for (const item of items) {
      const work = works.get(item.facts.id) ?? null;
      item.chip.draw(work);
      item.note.draw(work);
      item.group = tidy ? groupOf(work, item.facts) : null;
      if (item.group) n[item.group]++;
      const look: Look = !item.group ? "show"
        : item.group === "opened" ? (settings.fadeOpened ? "fade" : "show")
        : item.group === "skipped" ? (peek ? "fade" : settings.skipped)
        : settings.finished;
      item.blurb.classList.toggle("dogear-faded", look === "fade");
      item.blurb.classList.toggle("dogear-hidden", look === "hide");
    }
    if (!n.finished && !n.skipped) return host.remove();
    if (!host.isConnected) {
      // Skins can put a picture behind the page, so the bar uses the same background as the stories.
      const { backgroundColor, color } = getComputedStyle(items[0]!.blurb);
      if (!/^(transparent|rgba\(.*, 0\))$/.test(backgroundColor)) Object.assign(box.style, { backgroundColor, color });
      items[0]!.blurb.parentElement!.before(host);
    }
    const looks = el("span", { className: "set" }, ...(["show", "fade", "hide"] as const).map((look) => {
      const b = button({ show: "Show", fade: "Fade", hide: "Hide" }[look], () => void saveSettings({ finished: look }));
      b.setAttribute("aria-pressed", String(settings.finished === look));
      return b;
    }));
    looks.setAttribute("role", "group");
    looks.setAttribute("aria-label", "Finished stories");
    box.replaceChildren(
      fold(),
      ...(n.finished ? [el("span", {}, `${count(n.finished, "story", "stories")} here you've finished`), looks] : []),
      ...(n.skipped ? [
        el("span", {}, `${n.skipped} not for you${settings.skipped === "hide" && !peek ? ", hidden" : ""}`),
        ...(settings.skipped === "hide"
          ? [el("span", { className: "set" }, button(peek ? "Hide" : "Show", () => { peek = !peek; draw(); }))]
          : []),
      ] : []),
    );
  }
  async function load() {
    [settings, works] = [await loadSettings(), await loadWorks(items.map((i) => i.facts.id))];
    draw();
  }
  await load();
  const ids = new Set(items.map((i) => i.facts.id));
  onChange((changed, settingsToo) => {
    if (settingsToo || [...changed].some((id) => ids.has(id))) void load();
  });
}
