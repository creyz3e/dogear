import { getStats, monthOf, shortNumber, yearOf } from "./stats";
import { allWorks, loadSettings } from "./store";
import { el } from "./ui";
import { count, resumeUrl } from "./work";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

void (async () => {
  const [works, settings] = [await allWorks(), await loadSettings()];
  const now = new Date();
  const options = { history: true, hidden: settings.offCard, spicy: false };
  const year = getStats(works, yearOf(now.getFullYear()), options);
  const month = getStats(works, monthOf(now.getFullYear(), now.getMonth()), options);
  $("tally").textContent = year.stories ? `${count(year.stories, "story", "stories")} in ${now.getFullYear()}` : `Your ${now.getFullYear()} in fanfic`;
  $("tally-more").textContent = year.stories ? `${shortNumber(year.words)} words, ${month.stories} this month` : "See an example";

  const going = works.filter((w) => w.place && w.state !== "skip").sort((a, b) => b.place!.at - a.place!.at).slice(0, 12);
  $("going").hidden = !going.length;
  $("empty").hidden = going.length > 0;
  $("stories").append(...going.map((w) => {
    const place = w.place!;
    const bar = el("i");
    bar.style.setProperty("--done", `${Math.round(place.done * 100)}%`);
    const left = Math.round((w.words * (1 - place.done)) / 250);
    const time = left >= 90 ? `${Math.round(left / 60)} h left` : `${Math.max(1, left)} min left`;
    return el("li", {}, el("a", { href: resumeUrl(w), target: "_blank" },
      el("strong", { title: w.title }, w.title || "Untitled"),
      el("span", {}, `${w.posted > 1 ? `Chapter ${place.chapter} of ${w.posted}, ` : ""}about ${time}`),
      bar,
    ));
  }));
})();
