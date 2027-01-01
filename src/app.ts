import { drawCard, foldOf, themes, type CardOptions, type Shape } from "./card";
import { label } from "./chip";
import { sampleWorks } from "./sample";
import { getStats, monthOf, shortFandom, shortNumber, yearOf, type Period } from "./stats";
import { allWorks, clearWorks, loadSettings, makeBackup, mergeWorks, onChange, readBackup, removeWork, saveSettings, saveWork, saveWorks, type Look, type Settings } from "./store";
import { button, el } from "./ui";
import { count, resumeUrl, type Work } from "./work";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const pages = ["welcome", "card", "library", "settings"];
let works: Work[] = [];
let settings: Settings;

function show() {
  const page = pages.find((p) => `#${p}` === location.hash) ?? "card";
  for (const p of pages) $(p).hidden = p !== page;
  document.querySelectorAll("nav a").forEach((a) => {
    if (a.getAttribute("href") === `#${page}`) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  });
  removed = null;
  scrollTo(0, 0);
  if (page === "card") void drawMaker();
  if (page === "library") drawLibrary();
}

// ---- The card ----
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
interface Choice { when: string; period: Period }
let choices: Choice[] = [];

function listPeriods() {
  const now = new Date();
  const dates = works.flatMap((w) => [...w.reads.map((r) => r.at), ...(w.opened ? [w.opened] : [])]);
  const has = ({ from, to }: Period) => dates.some((d) => d >= from && d < to);
  const first = dates.length ? new Date(dates.reduce((a, b) => Math.min(a, b))).getFullYear() : now.getFullYear();
  const years = [], months = [];
  for (let y = now.getFullYear(); y >= Math.max(first, 2008); y--) {
    if (y === now.getFullYear() || has(yearOf(y))) years.push({ when: String(y), period: yearOf(y) });
  }
  for (let i = 0; i < 12; i++) {
    const m = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const period = monthOf(m.getFullYear(), m.getMonth());
    if (has(period)) months.push({ when: `${MONTHS[m.getMonth()]} ${m.getFullYear()}`, period });
  }
  const select = $<HTMLSelectElement>("period");
  const before = choices[Number(select.value)]?.when;
  choices = [...years, ...months];
  // On 3 January the year that matters is the one that just ended.
  if (!before && years.length > 1 && now.getMonth() === 0 && !has(years[0]!.period)) [choices[0], choices[1]] = [choices[1]!, choices[0]!];
  select.replaceChildren(...choices.map((c, i) => el("option", { value: String(i) }, c.when)));
  select.value = String(Math.max(0, choices.findIndex((c) => c.when === before)));
}

const checked = (key: string) => document.querySelector<HTMLInputElement>(`[data-show="${key}"]`)!.checked;
let isSample = false;
async function drawMaker() {
  await Promise.all([600, 800].map((w) => document.fonts.load(`${w} 40px "Bricolage Grotesque"`, "Aé"))).catch(() => {});
  const choice = choices[Number($<HTMLSelectElement>("period").value)]!;
  const options = { history: $<HTMLInputElement>("history").checked, hidden: settings.offCard, spicy: settings.spicy };
  let stats = getStats(works, choice.period, options);
  isSample = !stats.stories;
  if (isSample) stats = getStats(sampleWorks(choice.period.from, choice.period.to), choice.period, { ...options, hidden: [] });
  $("sample").hidden = !isSample;
  $("picks").hidden = isSample;
  $("history-row").hidden = !works.some((w) => w.opened);
  for (const id of ["download", "copy"]) $<HTMLButtonElement>(id).disabled = isSample;
  const card: CardOptions = {
    theme: themes.find((t) => t.id === settings.theme) ?? themes[0]!,
    shape: $<HTMLSelectElement>("shape").value as Shape,
    when: choice.when,
    name: $<HTMLInputElement>("name").value,
    show: { fandoms: checked("fandoms"), ship: checked("ship"), trope: checked("trope"), longest: checked("longest"), type: checked("type") },
  };
  const canvas = $<HTMLCanvasElement>("canvas");
  drawCard(canvas, stats, card);
  canvas.setAttribute("aria-label", `${isSample ? "Example card" : "Your card"}: ${choice.when} in fanfic, ${count(stats.stories, "story", "stories")}, ${shortNumber(stats.words)} words`);

  for (const b of $("themes").querySelectorAll("button")) b.setAttribute("aria-pressed", String(b.dataset.id === card.theme.id));
  if (isSample) return;
  const names = [...stats.fandoms.slice(0, 5), ...stats.ships.slice(0, 3), ...stats.tropes.slice(0, 4)].map((r) => r.name);
  const toggle = (name: string, off: boolean) => {
    const b = button(name, () => {
      const rest = settings.offCard.filter((n) => n.toLowerCase() !== name.toLowerCase());
      void change({ offCard: off ? rest : [...rest, name] });
    });
    b.setAttribute("aria-pressed", String(off));
    b.title = off ? "Allow on the card again" : "Leave off the card";
    return b;
  };
  $("names").replaceChildren(...settings.offCard.map((n) => toggle(n, true)), ...names.map((n) => toggle(n, false)));
}

async function change(edit: Partial<Settings>) {
  settings = { ...settings, ...edit };
  await saveSettings(edit);
  void drawMaker();
}
const picture = () => new Promise<Blob>((ok, no) => $<HTMLCanvasElement>("canvas").toBlob((b) => (b ? ok(b) : no(new Error("No picture"))), "image/png"));
function save(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  el("a", { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
let quiet = 0;
function say(text: string) {
  $("said").textContent = text;
  clearTimeout(quiet);
  quiet = window.setTimeout(() => ($("said").textContent = ""), 4000);
}
$("download").addEventListener("click", async () => {
  const when = choices[Number($<HTMLSelectElement>("period").value)]!.when;
  save(await picture(), `my-${when.toLowerCase().replace(" ", "-")}-in-fanfic.png`);
  say("Saved to your downloads.");
});
$("copy").addEventListener("click", async () => {
  try {
    await navigator.clipboard.write([new ClipboardItem({ "image/png": picture() })]);
    say("Copied. Paste it in your post.");
  } catch {
    say("Chrome didn't allow copying. Use Download.");
  }
});
$("themes").append(...themes.map((t) => {
  const b = button("", () => void change({ theme: t.id }));
  b.dataset.id = t.id;
  b.title = t.name;
  b.setAttribute("aria-label", t.name);
  b.style.background = t.paper;
  b.style.setProperty("--under", foldOf(t));
  return b;
}));
for (const input of document.querySelectorAll("#period, #shape, #history, [data-show]")) input.addEventListener("change", () => void drawMaker());
$("name").addEventListener("input", () => void drawMaker());
$("spicy").addEventListener("change", () => void change({ spicy: $<HTMLInputElement>("spicy").checked }));

// ---- The library ----
const PAGE = 100;
let shown = PAGE;
let removed: Work | null = null;
function drawLibrary() {
  const query = $<HTMLInputElement>("search").value.trim().toLowerCase();
  const filter = $<HTMLSelectElement>("filter").value;
  const found = works
    .filter((w) => w.state !== "new" || w.opened || w.note)
    .filter((w) => filter === "all" || (filter === "note" ? w.note : filter === "opened" ? w.state === "new" && w.opened : w.state === filter))
    .filter((w) => !query || [w.title, ...w.authors, ...w.fandoms, w.note].join("\n").toLowerCase().includes(query))
    .sort((a, b) => lastSeen(b) - lastSeen(a));
  $("found").textContent = works.length
    ? count(found.length, "story", "stories")
    : "Nothing here yet. Stories you read or mark on AO3 show up in this list.";
  if (removed) {
    const w = removed;
    const undo = button("Undo", async () => { removed = null; await saveWork(w); await reload(); }, "btn");
    $("found").replaceChildren(`Removed “${w.title}”. `, undo);
  }
  $("more").hidden = found.length <= shown;
  $("works").replaceChildren(...found.slice(0, shown).map((w) => el("li", {},
    el("div", {},
      el("a", { href: resumeUrl(w), target: "_blank" }, w.title || "Untitled"),
      el("span", {}, [w.authors.join(", ") || "Anonymous", w.fandoms.map(shortFandom).slice(0, 2).join(", "), `${shortNumber(w.words)} words`].filter(Boolean).join(" · ")),
      !!w.note && el("p", {}, w.note),
    ),
    el("em", {}, label(w, w.posted)),
    button("Remove", async () => {
      removed = w;
      await removeWork(w.id);
      await reload();
    }),
  )));
}
const lastSeen = (w: Work) => Math.max(w.place?.at ?? 0, w.reads.at(-1)?.at ?? 0, w.opened ?? 0, w.state === "skip" || w.note || (w.state === "finished" && !w.reads.length) ? w.updatedAt : 0);
$("search").addEventListener("input", () => { shown = PAGE; drawLibrary(); });
$("filter").addEventListener("change", () => { shown = PAGE; drawLibrary(); });
$("more").addEventListener("click", () => { shown += PAGE; drawLibrary(); });

// ---- Settings ----
for (const key of ["finished", "skipped"] as const) {
  $(key).addEventListener("change", () => void saveSettings({ [key]: $<HTMLSelectElement>(key).value as Look }));
}
for (const key of ["fadeOpened", "auto"] as const) {
  $(key).addEventListener("change", () => void saveSettings({ [key]: $<HTMLInputElement>(key).checked }));
}
const tell = (text: string) => ($("data-said").textContent = text);
$("export").addEventListener("click", () => {
  save(new Blob([makeBackup(works)], { type: "application/json" }), `dogear-${new Date().toISOString().slice(0, 10)}.json`);
  tell(`Saved ${count(works.length, "story", "stories")} to a file.`);
});
$("import").addEventListener("click", () => $("file").click());
$("file").addEventListener("change", async () => {
  const input = $<HTMLInputElement>("file");
  const file = input.files?.[0];
  input.value = "";
  if (!file) return;
  try {
    const incoming = readBackup(await file.text());
    await saveWorks(mergeWorks(works, incoming));
    await reload();
    tell(`Loaded ${count(incoming.length, "story", "stories")}.`);
  } catch {
    tell("That file isn't a Dogear backup.");
  }
});
let sure = false;
$("clear").addEventListener("click", async () => {
  if (!sure) {
    sure = true;
    $("clear").textContent = `Really delete ${count(works.length, "story", "stories")}?`;
    setTimeout(() => { sure = false; $("clear").textContent = "Delete everything"; }, 5000);
    return;
  }
  sure = false;
  $("clear").textContent = "Delete everything";
  await clearWorks();
  await reload();
  tell("Deleted. Your settings are still here.");
});

function fill() {
  for (const key of ["finished", "skipped"] as const) $<HTMLSelectElement>(key).value = settings[key];
  for (const key of ["fadeOpened", "auto", "spicy"] as const) $<HTMLInputElement>(key).checked = settings[key];
}
async function reload() {
  [works, settings] = [await allWorks(), await loadSettings()];
  fill();
  listPeriods();
  if (!$("card").hidden) void drawMaker();
  if (!$("library").hidden) drawLibrary();
}
let soon = 0;
onChange((ids) => {
  if (!ids.size) return;
  clearTimeout(soon);
  soon = window.setTimeout(() => void reload(), 400);
});
void reload().then(() => {
  show();
  addEventListener("hashchange", show);
});
