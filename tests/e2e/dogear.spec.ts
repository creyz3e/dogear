import type { Page } from "@playwright/test";
import { AO3, expect, extensionUrl, fics, historyPage, known, lineText, listPage, scrollToPara, store, stored, test, workPage } from "./fixtures";

const LIST = `${AO3}/tags/test/works`;
const [lamp, letters, tide, sugar, guide] = fics as [typeof fics[0] & {}, typeof fics[0] & {}, typeof fics[0] & {}, typeof fics[0] & {}, typeof fics[0] & {}];
const blurb = (page: Page, id: number) => page.locator(`#work_${id}`);
const chip = (page: Page, id: number) => blurb(page, id).locator(".dogear-chip button").first();
const wait = (page: Page, seconds: number) => page.waitForTimeout(seconds * 1000);

test("marks a story in a list, fades it, and clears it again", async ({ page, worker }) => {
  await page.goto(LIST);
  await expect(page.locator(".dogear-chip")).toHaveCount(5);
  await expect(page.locator(".dogear-bar")).toHaveCount(0);
  await chip(page, letters.id).click();
  await page.getByRole("button", { name: "Mark as finished" }).click();
  await expect(chip(page, letters.id)).toContainText("Finished");
  await expect(blurb(page, letters.id)).toHaveClass(/dogear-faded/);
  expect(await stored(worker, letters.id)).toMatchObject({ state: "finished", words: 9240, reads: [{ words: 9240 }], ships: [letters.ship] });

  await page.locator(".dogear-bar").getByRole("button", { name: "Hide" }).click();
  await expect(blurb(page, letters.id)).toBeHidden();
  await page.locator(".dogear-bar").getByRole("button", { name: "Show" }).click();
  await expect(blurb(page, letters.id)).not.toHaveClass(/dogear-faded/);

  await chip(page, letters.id).click();
  await page.getByRole("button", { name: "Clear my mark" }).click();
  await expect(page.locator(".dogear-bar")).toHaveCount(0);
  expect(await stored(worker, letters.id)).toBeUndefined();
});

test("hides stories that aren't for the reader, but not in their own bookmarks", async ({ page }) => {
  await page.goto(LIST);
  await chip(page, sugar.id).click();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(blurb(page, sugar.id)).toBeHidden();
  await page.locator(".dogear-bar").getByRole("button", { name: "Show" }).click();
  await expect(blurb(page, sugar.id)).toBeVisible();
  await page.goto(`${AO3}/users/reader/bookmarks`);
  await expect(chip(page, sugar.id)).toContainText("Not for me");
  await expect(blurb(page, sugar.id)).toBeVisible();
  await expect(page.locator(".dogear-bar")).toHaveCount(0);
});

test("a story with new chapters stands out instead of fading", async ({ page, worker }) => {
  await store(worker, [known(tide, { state: "finished", readTo: 7, posted: 7, reads: [{ at: 1, words: 5 }] })]);
  await page.goto(LIST);
  await expect(chip(page, tide.id)).toHaveText("2 new chapters");
  await expect(blurb(page, tide.id)).not.toHaveClass(/dogear-faded/);
});

test("goes back to the exact line, in another chapter", async ({ page, worker, context }) => {
  await page.goto(`${AO3}/works/${guide.id}/chapters/${guide.id * 100 + 3}`);
  await scrollToPara(page, 14);
  const line = await lineText(page);
  await wait(page, 10);
  const saved = await stored(worker, guide.id);
  expect(saved).toMatchObject({ state: "reading", place: { chapter: 3, chapterId: String(guide.id * 100 + 3), para: 14 } });

  // Later, from the first chapter, in a window of another size
  const later = await context.newPage();
  await later.setViewportSize({ width: 800, height: 700 });
  await later.goto(`${AO3}/works/${guide.id}`);
  await expect(later.locator(".dogear-pill")).toContainText("You stopped in chapter 3");
  await later.getByRole("button", { name: "Go to my line" }).click();
  await later.waitForURL(/chapters\/10503/);
  await expect.poll(() => lineText(later)).toBe(line);

  // And in "Entire Work"
  await later.goto(`${AO3}/works/${guide.id}?view_full_work=true`);
  await later.getByRole("button", { name: "Go to my line" }).click();
  await expect.poll(() => lineText(later)).toBe(line);
});

test("finds the line again after the author adds paragraphs", async ({ page, pages, worker }) => {
  await page.goto(`${AO3}/works/${letters.id}`);
  await scrollToPara(page, 12);
  const line = await lineText(page);
  await wait(page, 10);
  expect((await stored(worker, letters.id))?.place?.para).toBe(12);
  pages[`/works/${letters.id}`] = workPage(letters, 1).replace('Work Text:</h3><div class="userstuff">', 'Work Text:</h3><div class="userstuff"><p>New one.</p><p>New two.</p><p>New three.</p>');
  await page.reload();
  await page.getByRole("button", { name: "Go to my line" }).click();
  await expect.poll(() => lineText(page)).toBe(line);
});

test("a quick look leaves no trace, and the old line survives a visit to the top", async ({ page, worker }) => {
  await page.goto(`${AO3}/works/${letters.id}`);
  await scrollToPara(page, 5);
  await wait(page, 2);
  await page.goto(LIST);
  expect(await stored(worker, letters.id)).toBeUndefined();

  const place = { chapter: 4, chapterId: "10504", para: 9, part: 0.2, text: "", done: 0.5, at: 1 };
  await store(worker, [known(guide, { state: "reading", place })]);
  await page.goto(`${AO3}/works/${guide.id}`);
  await scrollToPara(page, 3);
  await wait(page, 11);
  expect((await stored(worker, guide.id))?.place).toEqual(place);
});

test("offers the line when coming back, not when reading on", async ({ page, worker, pages }) => {
  const next = (n: number) => workPage(guide, n).replace("</ul>", `<li class="chapter next"><a href="/works/105/chapters/${10500 + n + 1}">Next Chapter</a></li></ul>`);
  pages["/works/105/chapters/10502"] = next(2);
  await store(worker, [known(guide, { state: "reading", place: { chapter: 2, chapterId: "10502", para: 20, part: 0.4, text: "", done: 0.3, at: Date.now() } })]);
  await page.goto(`${AO3}/works/105/chapters/10502`);
  await expect(page.locator(".dogear-pill")).toHaveCount(1);
  // Getting there without the button counts too.
  await scrollToPara(page, 20);
  await expect(page.locator(".dogear-pill")).toHaveCount(0);
  await page.getByRole("link", { name: "Next Chapter" }).click();
  await page.waitForURL(/10503/);
  await expect(page.locator(".dogear-chip")).toHaveCount(1);
  await scrollToPara(page, 8);
  await wait(page, 10);
  await expect(page.locator(".dogear-pill")).toHaveCount(0);
  expect((await stored(worker, guide.id))?.place).toMatchObject({ chapter: 3, para: 8 });
});

test("counts a story at its last line, but not when skipping to the end", async ({ page, worker }) => {
  await page.goto(`${AO3}/works/${sugar.id}`);
  const bottom = () => page.locator(".dogear-end").evaluate((e) => e.scrollIntoView({ block: "end" }));
  await scrollToPara(page, 2);
  await bottom();
  await wait(page, 5);
  await expect(page.locator(".dogear-end")).toContainText("Mark as finished");
  expect((await stored(worker, sugar.id))?.state ?? "new").not.toBe("finished");

  // From close to the end, a few seconds are enough.
  await store(worker, [known(sugar, { state: "reading", place: { chapter: 1, chapterId: null, para: 28, part: 0, text: "", done: 0.9, at: 1 } })]);
  await page.goto(`${AO3}/works/${sugar.id}#dogear`);
  await page.reload();
  if (await page.getByRole("button", { name: "Go to my line" }).isVisible()) await page.getByRole("button", { name: "Go to my line" }).click();
  await bottom();
  await expect(page.locator(".dogear-end")).toContainText("Counted in your", { timeout: 15_000 });
  expect(await stored(worker, sugar.id)).toMatchObject({ state: "finished", place: null, reads: [{ words: 3870 }] });
  await page.getByRole("button", { name: "Undo" }).click();
  await expect.poll(async () => (await stored(worker, sugar.id))?.reads.length).toBe(0);
  await wait(page, 4);
  expect((await stored(worker, sugar.id))?.reads).toEqual([]);
});

test("reads the AO3 history slowly, waits when asked, and stops at January", async ({ page, pages, worker }) => {
  test.setTimeout(60_000);
  const asked: number[] = [];
  let busy = true;
  const year = new Date().getFullYear() - (new Date().getMonth() < 3 ? 1 : 0);
  pages["/users/reader/readings"] = (url) => {
    const n = Number(url.searchParams.get("page") ?? 1);
    if (url.searchParams.has("page")) {
      asked.push(Date.now());
      if (n === 2 && busy) { busy = false; return { status: 429, headers: { "retry-after": "2" }, body: "Retry later" }; }
    }
    const list = n === 1 ? [{ ...lamp, visited: "about 2 hours" }, { ...letters, visited: `12 Feb ${year}` }]
      : [{ ...sugar, visited: `02 Jan ${year}` }, { ...tide, visited: `30 Dec ${year - 1}` }];
    return { body: historyPage(list, n, 5) };
  };
  await store(worker, [known(lamp, { state: "finished", readTo: 12, reads: [{ at: 5, words: 9 }] })]);
  await page.goto(`${AO3}/#dogear-history`);
  await page.waitForURL(/users\/reader\/readings/);
  await page.getByRole("button", { name: `Since January ${year}` }).click();
  await expect(page.locator(".dogear-import")).toContainText("Your history is in", { timeout: 30_000 });
  await expect(page.locator(".dogear-import")).toContainText("3 stories saved");
  expect(asked).toHaveLength(3);
  expect(asked[1]! - asked[0]!).toBeGreaterThan(4500);
  expect(asked[2]! - asked[1]!).toBeGreaterThan(1900);
  expect(await stored(worker, lamp.id)).toMatchObject({ state: "finished", reads: [{ at: 5 }] });
  expect((await stored(worker, sugar.id))?.opened).toBe(new Date(year, 0, 2, 12).getTime());
  expect(await stored(worker, tide.id)).toBeUndefined();
  await page.goto(LIST);
  await expect(blurb(page, sugar.id)).toHaveClass(/dogear-faded/);
  await expect(chip(page, sugar.id)).toContainText("Opened 2 Jan");
});

test("makes a card, leaves off what the reader hides, and downloads it", async ({ page, worker }) => {
  await page.goto(extensionUrl(worker, "app.html#card"));
  await expect(page.locator("#sample")).toBeVisible();
  await expect(page.locator("#download")).toBeDisabled();
  await store(worker, [lamp, letters, tide].map((f) => known(f, { state: "finished", readTo: f.posted, reads: [{ at: Date.now(), words: f.words }] })));
  await expect(page.locator("#sample")).toBeHidden();
  await expect(page.locator("#canvas")).toHaveAttribute("aria-label", /Your card: \d{4} in fanfic, 3 stories, 155k words/);
  const names = page.locator("#names button");
  await names.filter({ hasText: "Good Omens" }).click();
  await expect(names.filter({ hasText: "Good Omens" })).toHaveAttribute("aria-pressed", "true");
  const download = page.waitForEvent("download");
  await page.locator("#download").click();
  expect((await download).suggestedFilename()).toMatch(/^my-\d{4}-in-fanfic\.png$/);
  await page.locator("#period").selectOption({ index: 1 });
  await expect(page.locator("#canvas")).toHaveAttribute("aria-label", /Your card: [A-Z][a-z]+ \d{4} in fanfic/);
});

test("popup, library, and a backup that goes out and comes back", async ({ page, worker }) => {
  await store(worker, [
    known(guide, { state: "reading", place: { chapter: 4, chapterId: "10504", para: 9, part: 0, text: "", done: 0.5, at: Date.now() } }),
    known(lamp, { state: "finished", readTo: 12, reads: [{ at: Date.now(), words: lamp.words }] }),
  ]);
  await page.goto(extensionUrl(worker, "popup.html"));
  await expect(page.locator("#tally")).toContainText("1 story in");
  await expect(page.locator("#stories a")).toHaveAttribute("href", `${AO3}/works/105/chapters/10504#dogear`);
  await expect(page.locator("#stories")).toContainText("Chapter 4 of 6, about 2 h left");

  await page.goto(extensionUrl(worker, "app.html#library"));
  await expect(page.locator("#works li")).toHaveCount(2);
  await page.locator("#search").fill("good omens");
  await expect(page.locator("#works li")).toHaveCount(1);
  await page.locator("#works button").click();
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.locator("#works li")).toHaveCount(1);

  await page.goto(extensionUrl(worker, "app.html#settings"));
  await page.reload();
  const download = page.waitForEvent("download");
  await page.locator("#export").click();
  const file = await (await download).path();
  await page.locator("#clear").click();
  await page.locator("#clear").click();
  await expect(page.locator("#data-said")).toContainText("Deleted");
  expect(await stored(worker, lamp.id)).toBeUndefined();
  await page.locator("#file").setInputFiles(file);
  await expect(page.locator("#data-said")).toContainText("Loaded 2 stories");
  expect((await stored(worker, guide.id))?.place?.para).toBe(9);
});

test("odd pages don't break it", async ({ page, pages }) => {
  const errors: string[] = [];
  page.on("console", (m) => m.type() === "error" && !/404|Failed to load/.test(m.text()) && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(e.message));
  // A series and a mystery work in a list, and a story that is one block of text
  pages["/odd"] = listPage([lamp]).replace("</ol>", '<li class="series blurb group"><h4 class="heading"><a href="/series/5">S</a></h4></li><li class="mystery work blurb group"><h4 class="heading">Mystery Work</h4></li></ol>');
  await page.goto(`${AO3}/odd`);
  await expect(page.locator(".dogear-chip")).toHaveCount(1);
  pages[`/works/${letters.id}`] = workPage(letters, 1, 1, () => Array.from({ length: 200 }, (_, i) => `Line ${i} of a story without paragraphs`).join("<br><br>"));
  await page.goto(`${AO3}/works/${letters.id}`);
  await expect(page.locator(".work.navigation .dogear-chip")).toHaveCount(1);
  pages["/works/999"] = "<html><body><p class='caution'>This work could have adult content.</p></body></html>";
  await page.goto(`${AO3}/works/999`);
  await expect(page.locator("[class^=dogear]")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("fading leaves a skin's story boxes solid, and the bar takes their background", async ({ page, worker }) => {
  await store(worker, [known(letters, { state: "finished" })]);
  await page.route(LIST, (r) => r.fulfill({ contentType: "text/html", body: listPage(fics).replace("</head>", "<style>body{background:repeating-linear-gradient(45deg,#f5b5d8 0 12px,#7b4a94 12px 24px)!important}li.blurb{background:#fffaf0!important}</style></head>") }));
  await page.goto(LIST);
  await expect(blurb(page, letters.id)).toHaveClass(/dogear-faded/);
  await expect(blurb(page, letters.id)).toHaveCSS("opacity", "1");
  await expect(blurb(page, letters.id).locator("> .header").first()).toHaveCSS("opacity", "0.36");
  await expect(page.locator(".dogear-bar .bar")).toHaveCSS("background-color", "rgb(255, 250, 240)");
});

test("the way back to the line fits a phone screen", async ({ page, worker }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await store(worker, [known(guide, { state: "reading", place: { chapter: 3, chapterId: "10503", para: 20, part: 0.4, text: "The lamp over the door had been burning", done: 0.3, at: 1 } })]);
  await page.goto(`${AO3}/works/${guide.id}`);
  const pill = page.locator(".dogear-pill .pill");
  await expect(pill).toBeVisible();
  const box = (await pill.boundingBox())!;
  const text = (await pill.locator("p").boundingBox())!;
  const go = (await pill.getByRole("button", { name: "Go to my line" }).boundingBox())!;
  expect(box.width).toBeGreaterThan(320);
  expect(text.y + text.height).toBeLessThanOrEqual(go.y);
  expect(go.height).toBeGreaterThanOrEqual(44);
});

test("keeps a note, shows it with a faded story, and lets it outlive the mark", async ({ page, worker }) => {
  await page.goto(LIST);
  await chip(page, sugar.id).click();
  await page.getByRole("button", { name: "Add a note" }).click();
  await page.keyboard.type("Too sweet for me\n<b>stopped</b> at the café");
  await page.getByRole("button", { name: "Save as not for me" }).click();
  await expect(blurb(page, sugar.id)).toBeHidden();
  await page.locator(".dogear-bar").getByRole("button", { name: "Show" }).click();
  const note = blurb(page, sugar.id).locator(".dogear-note");
  await expect(note).toContainText("<b>stopped</b> at the café");
  await expect(blurb(page, sugar.id)).toHaveClass(/dogear-faded/);
  await expect(note).toHaveCSS("opacity", "1");
  await expect(page.locator(".dogear-note:visible")).toHaveCount(1);

  await chip(page, sugar.id).click();
  await page.getByRole("button", { name: "Clear my mark" }).click();
  await expect(note).toBeVisible();
  expect(await stored(worker, sugar.id)).toMatchObject({ state: "new" });

  // Clicking elsewhere saves, Escape doesn't, and an empty note leaves nothing behind.
  await page.goto(`${AO3}/works/${sugar.id}`);
  await expect(page.locator(".dogear-note")).toContainText("Too sweet");
  const edit = async (text: string) => {
    await page.locator(".navigation .dogear-chip button").first().click();
    await page.getByRole("button", { name: "Edit note" }).click();
    await page.getByRole("textbox", { name: "Your note" }).fill(text);
  };
  await edit("Better the second time");
  await page.locator("#workskin h2").click();
  await expect(page.locator(".dogear-note")).toContainText("Better the second time");
  await edit("Oops");
  await page.keyboard.press("Escape");
  await expect(page.locator(".dogear-note")).toContainText("Better the second time");
  await edit("");
  await page.keyboard.press("Control+Enter");
  await expect(page.locator(".dogear-note")).toBeHidden();
  await expect.poll(() => stored(worker, sugar.id)).toBeUndefined();
});

test("the note box stays on a phone screen", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto(LIST);
  for (const f of fics) {
    await chip(page, f.id).click();
    await page.getByRole("button", { name: "Add a note" }).click();
    const box = (await page.locator(".write").boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(360);
    await page.keyboard.press("Escape");
  }
});

const kudos = (html: string, names: string[]) => html
  .replace('<div id="login"><a href="/users/login">Log In</a></div>', '<nav id="greeting"><ul><li><a href="/users/reader">Hi, reader!</a></li></ul></nav>')
  .replace('<p style="height:900px">', `<div id="kudos_message"></div><div id="kudos"><p class="kudos">${names.map((n) => `<a href="/users/${n}">${n}</a>`).join(", ")} left kudos on this work!</p></div><p style="height:900px">`);

test("asks once if kudos mean the story was read, without putting it on this year's card", async ({ page, pages, worker }) => {
  pages[`/works/${letters.id}`] = kudos(workPage(letters, 1), ["someone", "reader"]);
  pages[`/works/${sugar.id}`] = kudos(workPage(sugar, 1), ["someone", "reader2"]);
  const ask = page.locator(".dogear-pill");
  await page.goto(`${AO3}/works/${letters.id}`);
  await expect(ask).toContainText("You've left kudos here before");
  await ask.getByRole("button", { name: "Mark as finished" }).click();
  await expect(ask).toHaveCount(0);
  await expect(page.locator(".dogear-end")).toContainText("You finished this before");
  expect(await stored(worker, letters.id)).toMatchObject({ state: "finished", readTo: 1, reads: [] });
  await page.reload();
  await expect(page.locator(".dogear-end")).toContainText("You finished this before");
  await expect(ask).toHaveCount(0);

  // Another name isn't the reader. AO3's own answer to a second try is a sign too.
  await page.goto(`${AO3}/works/${sugar.id}`);
  await expect(page.locator(".dogear-end")).toBeVisible();
  await expect(ask).toHaveCount(0);
  const say = (text: string) => page.evaluate((t) => { document.querySelector("#kudos_message")!.textContent = t; }, text);
  await say("Thank you for leaving kudos!");
  await wait(page, 0.3);
  await expect(ask).toHaveCount(0);
  await say("You have already left kudos here. :)");
  await ask.getByRole("button", { name: "No, and don't ask again" }).click();
  await expect.poll(async () => (await stored(worker, sugar.id))?.kudosAsked).toBe(true);
  await page.reload();
  await expect(page.locator(".dogear-end")).toBeVisible();
  await say("You have already left kudos here. :)");
  await wait(page, 0.3);
  await expect(ask).toHaveCount(0);
  await page.goto(extensionUrl(worker, "app.html#library"));
  await expect(page.locator("#works li")).toHaveCount(1);
});
