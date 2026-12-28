// Makes the pictures for the store and the website from the real extension.
// AO3_CSS and AO3_ICONS point to copies of AO3's stylesheet and icon image, from github.com/otwcode/otwarchive.
import { chromium } from "@playwright/test";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fics, listPage, workPage } from "../tests/e2e/ao3.ts";

const dist = resolve("dist");
mkdirSync("store", { recursive: true });
mkdirSync("site/img", { recursive: true });
const context = await chromium.launchPersistentContext("", {
  channel: "chromium", viewport: { width: 1100, height: 760 }, deviceScaleFactor: 2, colorScheme: "light",
  args: [`--disable-extensions-except=${dist}`, `--load-extension=${dist}`],
});
const [lamp, letters, tide, sugar, guide] = fics;
const PROSE = [
  "The map stopped at the state line because Eddie had torn it there, back when neither of them thought they would get that far.",
  "“We could just drive,” Steve said. He had both hands on the wheel and his eyes on nothing. “People do that.”",
  "“People in films do that. People in films have money for gas.”",
  "She had left the porch light on for them, though it was past two and she would never admit to waiting up. Eddie turned the engine off. Neither of them moved.",
  "“If we go in,” Steve said, “we have to tell her.”",
  "Eddie looked at the light for a while. Moths were going round it in slow, stupid circles. He thought about the van, and the tape that only played one side, and how quiet it got when they crossed the river.",
  "“Then let's sit here,” he said, “for one more song.”",
  "Steve laughed, and it came out wrong, and he put his forehead down on the wheel. The horn went off. In the house, a second light came on.",
  "“Smooth,” said Eddie.",
];
await context.route("https://archiveofourown.org/**", (route) => {
  const { pathname } = new URL(route.request().url());
  if (pathname === "/images/imageset.png") return route.fulfill({ body: readFileSync(process.env.AO3_ICONS), contentType: "image/png" });
  const body = pathname.startsWith("/works/")
    ? workPage(guide, 1, 9, () => PROSE.map((p) => `<p>${p}</p>`).join(""))
    : listPage([lamp, tide, guide, letters]);
  return route.fulfill({ body: body.replace("</style>", "#header{display:none}#main{padding-top:14px}#outer{background:#fff}</style>"), contentType: "text/html; charset=utf-8" });
});
const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent("serviceworker"));
const known = (f, more) => ({
  id: String(f.id), title: f.title, authors: [f.author], fandoms: [f.fandom], ships: [f.ship], tags: f.tags, rating: "", words: f.words,
  posted: f.posted, planned: f.planned, state: "new", readTo: 0, place: null, reads: [], opened: null, updatedAt: 1, ...more,
});
const at = (day) => new Date(new Date().getFullYear(), 11, day).getTime();
const works = [
  known(lamp, { state: "finished", readTo: 12, reads: [{ at: at(3), words: lamp.words }] }),
  known(tide, { state: "finished", readTo: 7, reads: [{ at: at(9), words: 40000 }] }),
  known(guide, { state: "reading", place: { chapter: 4, chapterId: "10504", para: 5, part: 0, text: "She had left the porch light on for them, though it was past two", done: 0.55, at: at(27) } }),
];
await worker.evaluate((all) => chrome.storage.local.set(all), Object.fromEntries(works.map((w) => [`work:${w.id}`, w])));

const page = await context.newPage();
await page.goto("https://archiveofourown.org/tags/x/works");
await page.waitForTimeout(500);
await page.screenshot({ path: "site/img/list.png", clip: { x: 0, y: 50, width: 1100, height: 605 } });
await page.setViewportSize({ width: 700, height: 450 });
await page.goto("https://archiveofourown.org/works/105");
await page.waitForTimeout(700);
await page.evaluate(() => document.querySelector("#chapters .userstuff p").scrollIntoView({ block: "start" }));
await page.waitForTimeout(300);
await page.screenshot({ path: "site/img/line.png" });

// The example card, in every color
const app = await context.newPage();
await app.setViewportSize({ width: 1240, height: 860 });
await app.goto(new URL("app.html#card", worker.url()).href);
await worker.evaluate(() => chrome.storage.local.clear());
await app.waitForTimeout(900);
const cards = [];
for (let i = 0; i < 5; i++) {
  await app.locator("#themes button").nth(i).click();
  await app.waitForTimeout(250);
  cards.push(await app.locator("#canvas").evaluate((c) => c.toDataURL("image/png")));
}
const url = (path, type = "image/png") => `data:${type};base64,${readFileSync(path).toString("base64")}`;
const face = `@font-face{font-family:B;src:url(${url("static/fonts/bricolage.woff2", "font/woff2")});font-weight:200 800}`;
const icon = url("site/icon-light.svg", "image/svg+xml");
const frame = await context.newPage();
async function draw(path, width, height, body, css = "") {
  await frame.setViewportSize({ width, height });
  await frame.setContent(`<style>${face}*{box-sizing:border-box;margin:0}body{width:${width}px;height:${height}px;overflow:hidden;position:relative;background:#211733;color:#fbf7ff;font-family:B}
h1{font-weight:800;letter-spacing:-.03em;line-height:1;text-wrap:balance}p{color:#ddd2ec;line-height:1.35}.ear{position:absolute;top:0;right:0;width:96px;height:96px;background:linear-gradient(to top right,#ff7d92 50%,#fff calc(50% + .5px));border-bottom-left-radius:8px}
.shot{position:absolute;border-radius:12px;background:#fff;box-shadow:0 24px 60px rgb(0 0 0/.45)}.card{position:absolute;border-radius:5px;box-shadow:0 0 0 1px rgb(255 255 255/.12),0 20px 50px rgb(0 0 0/.45)}${css}</style>${body}`);
  await frame.evaluate(() => document.fonts.ready);
  await frame.waitForTimeout(150);
  const shot = await frame.screenshot({ scale: "css" });
  writeFileSync(path, shot);
}
const top = (title, text) => `<div class="ear"></div><h1 style="position:absolute;left:64px;top:56px;font-size:58px;width:1050px">${title}</h1><p style="position:absolute;left:64px;top:132px;font-size:25px;width:1000px">${text}</p>`;
await draw("store/1-card.png", 1280, 800, `<div class="ear"></div>
<div style="position:absolute;left:64px;top:210px;width:500px"><h1 style="font-size:76px">Your year in fanfic, on one shelf</h1><p style="font-size:26px;margin-top:26px">Every story you finish becomes a book. Post the card, and choose what's on it.</p></div>
<img class="card" src="${cards[4]}" style="height:560px;left:790px;top:128px;transform:rotate(7deg)"><img class="card" src="${cards[2]}" style="height:660px;left:610px;top:70px">`);
await draw("store/2-lists.png", 1280, 800, `${top("Stop opening fics you've already read", "Finished stories fade. New chapters stand out.")}<img class="shot" src="${url("site/img/list.png")}" style="left:64px;top:204px;width:1152px">`);
await draw("store/3-line.png", 1280, 800, `${top("Go back to the exact line", "Close the tab at 3 AM. One click takes you to where you stopped.")}<img class="shot" src="${url("site/img/line.png")}" style="left:190px;top:204px;width:900px">`);
await draw("store/4-colors.png", 1280, 800, `${top("A card that looks like you", "Five colors, two shapes, any year or month.")}${[0, 1, 3, 4].map((n) => cards[n]).map((c, i) => `<img class="card" src="${c}" style="width:272px;left:${64 + i * 294}px;top:${i % 2 ? 300 : 250}px">`).join("")}`);
await draw("store/promo-small.png", 440, 280, `<div class="ear" style="width:52px;height:52px"></div><div style="position:absolute;left:28px;top:66px;width:166px"><img src="${icon}" width="42"><h1 style="font-size:46px;margin-top:10px">Dogear</h1><p style="font-size:18px;margin-top:8px">A reading companion for AO3</p></div><img class="card" src="${cards[2]}" style="height:246px;left:218px;top:46px;transform:rotate(5deg)">`);
await draw("site/img/social.png", 1200, 630, `<div class="ear"></div><div style="position:absolute;left:64px;top:140px;width:560px"><img src="${icon}" width="64"><h1 style="font-size:74px;margin-top:22px">Every fic you read, on one shelf</h1><p style="font-size:27px;margin-top:22px">Dogear, a reading companion for AO3</p></div><img class="card" src="${cards[2]}" style="height:560px;left:660px;top:36px">`);
await context.close();
