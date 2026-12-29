/** The card on the website, drawn by the same code as in the extension. */
import { drawCard, foldOf, themes } from "./card";
import { sampleWorks } from "./sample";
import { getStats, yearOf } from "./stats";

const canvas = document.querySelector<HTMLCanvasElement>("#card")!;
const name = document.querySelector<HTMLInputElement>("#name")!;
const picks = document.querySelector<HTMLElement>("#themes")!;
// Until spring, the year people look back on is the last one.
const now = new Date();
const year = now.getMonth() < 3 ? now.getFullYear() - 1 : now.getFullYear();
const period = yearOf(year);
const stats = getStats(sampleWorks(period.from, period.to), period, { history: false, hidden: [], spicy: false });
let theme = themes.find((t) => t.id === "blush")!;

const draw = () => {
  drawCard(canvas, stats, {
    theme, shape: "post", when: String(year), name: name.value,
    show: { fandoms: true, ship: true, trope: true, longest: false, type: true },
  });
  for (const b of picks.children) b.setAttribute("aria-pressed", String((b as HTMLElement).title === theme.name));
};
for (const t of themes) {
  const b = document.createElement("button");
  b.type = "button";
  b.title = t.name;
  b.setAttribute("aria-label", `${t.name} card`);
  b.style.background = t.paper;
  b.style.setProperty("--under", foldOf(t));
  b.addEventListener("click", () => { theme = t; draw(); });
  picks.append(b);
}
name.addEventListener("input", draw);
void Promise.all([600, 800].map((w) => document.fonts.load(`${w} 40px "Bricolage Grotesque"`, "Aé"))).catch(() => {}).then(draw);
