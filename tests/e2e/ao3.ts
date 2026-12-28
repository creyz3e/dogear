import { existsSync, readFileSync } from "node:fs";

/** Copies of AO3's page structure, taken from the live site on 28 December 2026, filled with made-up stories. */
export interface Fic {
  id: number; title: string; author: string; fandom: string; ship?: string; tags?: string[];
  words: number; posted: number; planned: number | null; date?: string; visited?: string; rating?: string; summary?: string;
}
// Set AO3_CSS to a copy of AO3's stylesheet to see the pages as readers do.
const css = process.env.AO3_CSS && existsSync(process.env.AO3_CSS) ? readFileSync(process.env.AO3_CSS, "utf8") : ".landmark{font-size:0;height:0;margin:0}";
const tag = (name: string) => `<a class="tag" href="/tags/${encodeURIComponent(name)}/works">${name}</a>`;
const chapters = (f: Fic) => `${f.posted}/${f.planned ?? "?"}`;

export const shell = (main: string, user = "") => `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>AO3 copy</title><style>${css}</style></head>
<body class="${user ? "logged-in" : "logged-out"}"><div id="outer" class="wrapper"><header id="header" class="region"><h1 class="heading"><a href="/"><span>Archive of Our Own</span></a></h1>
${user ? `<nav id="greeting"><ul class="user navigation actions"><li><a href="/users/${user}">Hi, ${user}!</a></li></ul></nav>` : '<div id="login"><a href="/users/login">Log In</a></div>'}</header>
<div id="inner" class="wrapper"><div id="main" class="region" role="main">${main}</div></div></div></body></html>`;

const module = (f: Fic) => `<div class="header module"><h4 class="heading"><a href="/works/${f.id}">${f.title}</a> by <a rel="author" href="/users/x/pseuds/x">${f.author}</a></h4>
<h5 class="fandoms heading"><span class="landmark">Fandoms:</span> ${tag(f.fandom)} &nbsp;</h5>
<ul class="required-tags"><li><a class="help symbol question modal" href="/help"><span class="rating-teen rating" title="x"><span class="text">${f.rating ?? "Teen And Up Audiences"}</span></span></a></li><li><a class="help"><span class="warning-no warnings"><span class="text">No Warnings</span></span></a></li><li><a class="help"><span class="category-slash category"><span class="text">M/M</span></span></a></li><li><a class="help"><span class="complete-${f.planned === f.posted ? "yes" : "no"} iswip"><span class="text">x</span></span></a></li></ul>
<p class="datetime">${f.date ?? "28 Dec 2026"}</p></div>
<h6 class="landmark heading">Tags</h6><ul class="tags commas"><li class="warnings"><strong>${tag("No Archive Warnings Apply")}</strong></li>${f.ship ? `<li class="relationships">${tag(f.ship)}</li>` : ""}${(f.tags ?? []).map((t) => `<li class="freeforms">${tag(t)}</li>`).join(" ")}</ul>
<h6 class="landmark heading">Summary</h6><blockquote class="userstuff summary"><p>${f.summary ?? "A summary."}</p></blockquote>
<dl class="stats"><dt class="language">Language:</dt><dd class="language">English</dd><dt class="words">Words:</dt><dd class="words">${f.words.toLocaleString("en-US")}</dd><dt class="chapters">Chapters:</dt><dd class="chapters">${f.posted > 1 ? `<a href="/works/${f.id}/chapters/1">${f.posted}</a>/${f.planned ?? "?"}` : chapters(f)}</dd><dt class="hits">Hits:</dt><dd class="hits">901</dd></dl>`;

export const listPage = (fics: Fic[], user = "") => shell(`<h2 class="heading">${fics.length} Works</h2>
<ol class="work index group">${fics.map((f) => `<li id="work_${f.id}" class="work blurb group work-${f.id} user-1" role="article">${module(f)}</li>`).join("")}</ol>`, user);

export const historyPage = (fics: Fic[], page: number, pages: number, user = "reader") => shell(`<h2 class="heading">History</h2>
<ol class="reading work index group">${fics.map((f) => `<li id="work_${f.id}" class="reading work blurb group work-${f.id}" role="article">${module(f)}<div class="user module group"><h4 class="viewed heading"><span>Last visited:</span> ${f.visited} (Latest version.) Visited once</h4></div></li>`).join("")}
<li class="deleted reading work blurb group" role="article"><div class="user module group"><h4 class="viewed heading">(Deleted work, last visited 01 Dec 2026)</h4></div></li></ol>
<ol class="pagination actions" role="navigation">${Array.from({ length: pages }, (_, i) => `<li>${i + 1 === page ? `<span class="current">${i + 1}</span>` : `<a href="?page=${i + 1}">${i + 1}</a>`}</li>`).join("")}<li class="next">${page < pages ? `<a rel="next" href="?page=${page + 1}">Next →</a>` : '<span class="disabled">Next →</span>'}</li></ol>`, user);

const WORDS = "the lamp over the door had been burning since before either of them could remember and nobody in the village would say who filled it although everyone agreed that somebody must and that it was better not to ask on a night when the wind came in off the water".split(" ");
export function paragraph(seed: number, length = 70) {
  const words = Array.from({ length }, (_, i) => WORDS[(seed * 7 + i * (1 + (seed % 3))) % WORDS.length]!);
  const text = `${["Rowan", "Later", "Outside", "Nobody", "Still"][seed % 5]} ${seed} ${words.join(" ")}`;
  return `${text}.`;
}
const prose = (chapter: number, paras: number) => Array.from({ length: paras }, (_, i) => `<p>${paragraph(chapter * 100 + i)}</p>`).join("\n");
const chapterId = (f: Fic, n: number) => f.id * 100 + n;

export function workPage(f: Fic, chapter: number | "all", paras = 30, body?: (n: number) => string) {
  const text = body ?? ((n: number) => prose(n, paras));
  const single = f.posted === 1 && f.planned === 1;
  const which = chapter === "all" ? Array.from({ length: f.posted }, (_, i) => i + 1) : [chapter];
  const inside = single
    ? `<h3 class="landmark heading" id="work">Work Text:</h3><div class="userstuff">${text(1)}</div>`
    : which.map((n) => `<div class="chapter" id="chapter-${n}"><div class="chapter preface group"><h3 class="title"><a href="/works/${f.id}/chapters/${chapterId(f, n)}">Chapter ${n}</a></h3></div>
<div class="userstuff module" role="article"><h3 class="landmark heading" id="work">Chapter Text</h3>${text(n)}</div></div>`).join("");
  const group = (name: string, tags: string[]) => (tags.length ? `<dt class="${name} tags">${name}:</dt><dd class="${name} tags"><ul class="commas">${tags.map((t) => `<li>${tag(t)}</li>`).join("")}</ul></dd>` : "");
  return shell(`<div class="work"><ul class="work navigation actions">${chapter !== "all" && f.posted > 1 ? `<li class="chapter entire"><a href="/works/${f.id}?view_full_work=true">Entire Work</a></li>` : ""}<li class="comments"><a href="#comments">Comments</a></li><li class="share"><a href="/works/${f.id}/share">Share</a></li></ul>
<div class="wrapper"><dl class="work meta group">${group("rating", [f.rating ?? "Teen And Up Audiences"])}${group("fandom", [f.fandom])}${group("relationship", f.ship ? [f.ship] : [])}${group("freeform", f.tags ?? [])}
<dt class="stats">Stats:</dt><dd class="stats"><dl class="stats"><dt class="words">Words:</dt><dd class="words">${f.words.toLocaleString("en-US")}</dd><dt class="chapters">Chapters:</dt><dd class="chapters">${chapters(f)}</dd></dl></dd></dl></div>
<div id="work-skin" class="wrapper"><div id="workskin"><div class="preface group"><h2 class="title heading">${f.title}</h2><h3 class="byline heading"><a rel="author" href="/users/x">${f.author}</a></h3></div>
<div id="chapters" role="article">${inside}</div></div></div></div><div id="feedback" class="feedback"><h3 class="heading">Comments</h3><p style="height:900px">Comment box</p></div>`);
}
export const fics: Fic[] = [
  { id: 101, title: "The Lamplighter's Apprentice", author: "saltmarsh", fandom: "Good Omens (TV)", ship: "Aziraphale/Crowley (Good Omens)", tags: ["Slow Burn", "Mutual Pining", "Alternate Universe - Lighthouse"], words: 84120, posted: 12, planned: 12, summary: "The village needs someone to keep the light. Crowley needs somewhere nobody will look for him." },
  { id: 102, title: "Seven Letters I Didn't Send", author: "inkandivy", fandom: "Harry Potter - J. K. Rowling", ship: "Remus Lupin/Sirius Black", tags: ["Epistolary", "Hurt/Comfort"], words: 9240, posted: 1, planned: 1, summary: "Remus writes them all. He keeps them in a biscuit tin." },
  { id: 103, title: "What the Tide Brings Back", author: "gullsong", fandom: "Our Flag Means Death (TV)", ship: "Blackbeard | Edward Teach/Stede Bonnet", tags: ["Found Family", "Slow Burn"], words: 61300, posted: 9, planned: null, summary: "Stede opens an inn. The first guest won't give a name." },
  { id: 104, title: "Sugar, No Milk", author: "halfpastnine", fandom: "Sherlock (TV)", ship: "Sherlock Holmes/John Watson", tags: ["Alternate Universe - Coffee Shops &amp; Cafés", "Fluff"], words: 3870, posted: 1, planned: 1, summary: "John only came in to get out of the rain." },
  { id: 105, title: "A Field Guide to Leaving", author: "norna", fandom: "Stranger Things (TV 2016)", ship: "Steve Harrington/Eddie Munson", tags: ["Road Trips", "Angst with a Happy Ending"], words: 47600, posted: 6, planned: 10, summary: "Two boys, one van, and a map that stops at the state line." },
];
