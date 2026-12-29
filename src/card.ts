import { compare, shortNumber, type Stats } from "./stats";

export interface Theme { id: string; name: string; paper: string; ink: string; soft: string; under: string; spines: [string, string, string, string]; plain: string; stripes?: string[] }
/** "under" is the back of the folded corner. "plain" is for stories outside the top four fandoms. "stripes" fill the folded corner and the shelf boards. */
export const themes: Theme[] = [
  { id: "midnight", name: "Midnight", paper: "#211733", ink: "#fbf7ff", soft: "#b6a7cf", under: "#ff7d92", spines: ["#ff7d92", "#ffc05c", "#7fd8c4", "#a48bff"], plain: "#4d3d6b" },
  { id: "paper", name: "Paper", paper: "#ffffff", ink: "#17131f", soft: "#6d6678", under: "#e0405e", spines: ["#e0405e", "#2456d6", "#f0a202", "#14866d"], plain: "#cfcad8" },
  { id: "blush", name: "Blush", paper: "#ffd3dc", ink: "#4a0d24", soft: "#8d4560", under: "#c81e4f", spines: ["#c81e4f", "#ff7a45", "#7a2a8c", "#2e6f8e"], plain: "#eda5b6" },
  { id: "forest", name: "Forest", paper: "#0f3b35", ink: "#effaf3", soft: "#94beaf", under: "#f6c945", spines: ["#f6c945", "#ff8d66", "#bfe8a6", "#6fc3e8"], plain: "#2a6358" },
  { id: "sky", name: "Sky", paper: "#2f5bea", ink: "#ffffff", soft: "#c8d5ff", under: "#ffe14d", spines: ["#ffe14d", "#ff9ac1", "#8ff0d8", "#ffffff"], plain: "#6a8bf5" },
  { id: "pride", name: "Pride", paper: "#fff6e6", ink: "#1d1430", soft: "#6f6480", under: "#7a2f9e", spines: ["#e5322d", "#1f5fd0", "#ff9a1f", "#139a4b"], plain: "#cbb6e6", stripes: ["#e5322d", "#ff9a1f", "#ffdd2e", "#139a4b", "#1f5fd0", "#7a2f9e"] },
];
/** The folded corner on a color button, as gradient stops. The style sheet ends the last one at 50%. */
export const foldOf = (t: Theme) => t.stripes?.map((c, i, all) => `${c} ${(i * 50) / all.length}%${i < all.length - 1 ? ` ${((i + 1) * 50) / all.length}%` : ""}`).join(", ") ?? t.under;
export type Shape = "post" | "story";
export const sizes: Record<Shape, [number, number]> = { post: [1080, 1350], story: [1080, 1920] };
export interface CardOptions {
  theme: Theme;
  shape: Shape;
  /** "2026" or "March 2027". */
  when: string;
  name: string;
  show: { fandoms: boolean; ship: boolean; trope: boolean; longest: boolean; type: boolean };
}

const FONT = '"Bricolage Grotesque", system-ui, "Segoe UI", "Hiragino Sans", "Noto Sans CJK JP", "Yu Gothic", sans-serif';
type Ctx = CanvasRenderingContext2D;
const font = (ctx: Ctx, size: number, weight = 500) => { ctx.font = `${weight} ${size}px ${FONT}`; };

/** Shortens text with an ellipsis until it fits. */
function fit(ctx: Ctx, text: string, width: number) {
  if (ctx.measureText(text).width <= width) return text;
  const letters = [...text];
  while (letters.length > 1 && ctx.measureText(`${letters.join("").trimEnd()}…`).width > width) letters.pop();
  return `${letters.join("").trimEnd()}…`;
}
/** Makes text smaller until it fits, and only then shortens it. */
function sized(ctx: Ctx, text: string, x: number, y: number, width: number, size: number, least: number, weight: number) {
  let s = size;
  font(ctx, s, weight);
  while (s > least && ctx.measureText(text).width > width) font(ctx, (s -= 2), weight);
  ctx.fillText(fit(ctx, text, width), x, y);
}

/** Same story, same book: sizes come from its id, so the shelf doesn't jump around when it's drawn again. */
const chance = (id: string, salt: number) => {
  let h = 2166136261 ^ salt;
  for (const c of id) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
};

export interface Book { x: number; row: number; width: number; height: number; color: number; lean: boolean }
/** Places one book per story. Longer stories are thicker, and everything shrinks together until it fits. */
export function shelve(items: { id: string; words: number; fandoms: string[] }[], top: string[], width: number, rows: number, high: number): Book[] {
  const thick = items.map((i) => 9 + Math.sqrt(Math.max(0, i.words)) / 7.5);
  const least = Math.min(1.2, (width * rows) / Math.max(1, items.length) / 1.3);
  const pack = (scale: number) => {
    const books: Book[] = [];
    let x = 0, row = 0;
    for (const [n, item] of items.entries()) {
      const w = Math.max(least, thick[n]! * scale);
      if (x + w > width) { row++; x = 0; if (row >= rows) return null; }
      const color = top.findIndex((f) => item.fandoms.some((g) => g.toLowerCase() === f.toLowerCase()));
      books.push({ x, row, width: w, height: high * (0.66 + 0.34 * chance(item.id, 7)), color, lean: false });
      x += w + Math.min(3, w * 0.12);
    }
    return books;
  };
  let low = 0.001, best = pack(low) ?? [], up = 4.2;
  if (pack(up)) best = pack(up)!;
  else for (let i = 0; i < 24; i++) {
    const mid = (low + up) / 2;
    const got = pack(mid);
    if (got) { best = got; low = mid; } else up = mid;
  }
  // The last book leans on the others when there's room for it.
  const end = best.at(-1);
  if (end && best.length > 2 && end.width > 12 && end.x > end.width && end.x + end.width + end.height * 0.3 < width) end.lean = true;
  return best;
}

export function drawCard(canvas: HTMLCanvasElement, stats: Stats, o: CardOptions) {
  const [W, H] = sizes[o.shape];
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;
  const t = o.theme;
  const pad = 84, inner = W - pad * 2, tall = o.shape === "story";
  const ear = 190;

  ctx.fillStyle = t.paper;
  ctx.fillRect(0, 0, W, H);

  // Title
  let y = tall ? 250 : 150;
  ctx.fillStyle = t.ink;
  ctx.textBaseline = "alphabetic";
  const owner = o.name.trim() ? `${o.name.trim()}${/s$/i.test(o.name.trim()) ? "’" : "’s"}` : "My";
  sized(ctx, `${owner} ${o.when}`, pad, y, inner - ear + 40, 86, 44, 780);
  y += 84;
  sized(ctx, "in fanfic", pad, y, inner, 86, 44, 780);

  // The two numbers
  y += tall ? 214 : 176;
  const stories = stats.stories.toLocaleString("en-US");
  const words = shortNumber(stats.words);
  const big = tall ? 176 : 150;
  let size = big;
  font(ctx, size, 800);
  const gap = 64;
  while (size > 70 && ctx.measureText(stories).width + ctx.measureText(words).width + gap > inner) font(ctx, (size -= 4), 800);
  const second = pad + Math.max(ctx.measureText(stories).width, 300) + gap;
  ctx.fillText(stories, pad - 6, y);
  ctx.fillText(words, second - 6, y);
  font(ctx, 34, 560);
  ctx.fillStyle = t.soft;
  y += 52;
  ctx.fillText(`${stats.stories === 1 ? "story" : "stories"} ${stats.opened ? "opened" : "finished"}`, pad, y);
  ctx.fillText(stats.opened ? "words in them" : "words read", second, y);

  // The shelf, one book per story
  const shown = o.show.fandoms ? stats.fandoms.slice(0, 4).map((f) => f.name) : [];
  const facts: [string, string][] = [];
  if (o.show.ship && stats.ships[0]) facts.push(["Most-read pairing", stats.ships[0].name]);
  if (o.show.trope && stats.tropes[0]) facts.push(["Favorite trope", stats.tropes[0].name]);
  if (o.show.longest && stats.longest) facts.push(["Longest story", stats.longest.title]);
  const legendRows = Math.ceil(shown.length / 2);
  const foot = H - (tall ? 170 : 74);
  const typeHigh = o.show.type ? 124 : 0;
  const factRows = Math.ceil(facts.length / 2);
  const below = 44 + legendRows * 54 + (factRows ? 26 + factRows * 100 : 0) + typeHigh + 76;
  const shelfTop = y + 48;
  const room = foot - below - shelfTop;
  // A second shelf keeps the books from getting too thin to look like books.
  const thin = stats.items.length > 45 || stats.words > 1.5e6;
  const rows = !thin ? 1 : room > 600 && stats.items.length > 160 ? 3 : room > 250 ? 2 : 1;
  const rowHigh = room / rows;
  const books = shelve(stats.items, shown, inner, rows, Math.min(rows > 1 ? 330 : 480, rowHigh - (rows > 1 ? 36 : 26)));
  for (const b of books) {
    const base = shelfTop + (b.row + 1) * rowHigh - 14;
    ctx.fillStyle = b.color < 0 ? t.plain : t.spines[b.color]!;
    ctx.save();
    ctx.translate(pad + b.x + (b.lean ? b.height * 0.21 + 2 : 0), base);
    if (b.lean) ctx.rotate(-0.21);
    ctx.beginPath();
    ctx.roundRect(0, -b.height, b.width, b.height, Math.min(5, b.width / 4));
    ctx.fill();
    if (b.width > 15) {
      // Bands on the spine, in the card's own color.
      ctx.fillStyle = t.paper;
      ctx.globalAlpha = 0.32;
      ctx.fillRect(0, -b.height * 0.86, b.width, 5);
      ctx.fillRect(0, -b.height * 0.2, b.width, 5);
    }
    ctx.restore();
  }
  ctx.fillStyle = t.ink;
  for (let r = 0; r < rows; r++) {
    const board = shelfTop + (r + 1) * rowHigh - 14;
    if (t.stripes) t.stripes.forEach((c, i) => { ctx.fillStyle = c; ctx.fillRect(pad, board + i * 3, inner, 3); });
    else ctx.fillRect(pad, board, inner, 6);
  }
  y = foot - below + 44;

  // Which color is which fandom
  shown.forEach((name, i) => {
    const x = pad + (i % 2) * (inner / 2 + 10), line = y + Math.floor(i / 2) * 54 + 18;
    ctx.fillStyle = t.spines[i]!;
    ctx.beginPath();
    ctx.roundRect(x, line - 26, 18, 32, 4);
    ctx.fill();
    ctx.fillStyle = t.ink;
    sized(ctx, name, x + 34, line, inner / 2 - 44, 34, 28, 620);
  });
  y += legendRows * 54;

  if (factRows) y += 26;
  facts.forEach(([what, value], i) => {
    const alone = i === facts.length - 1 && i % 2 === 0;
    const x = pad + (i % 2) * (inner / 2 + 10), line = y + Math.floor(i / 2) * 100;
    ctx.fillStyle = t.soft;
    font(ctx, 28, 520);
    ctx.fillText(what, x, line + 26);
    ctx.fillStyle = t.ink;
    sized(ctx, value, x, line + 68, alone ? inner : inner / 2 - 20, 38, 27, 680);
  });
  y += factRows * 100;

  if (o.show.type) {
    ctx.fillStyle = t.under;
    ctx.beginPath();
    ctx.roundRect(pad, y + 6, inner, 100, 14);
    ctx.fill();
    ctx.fillStyle = dark(t.under) ? "#ffffff" : "#1b1426";
    font(ctx, 42, 760);
    const nameWide = ctx.measureText(stats.type.name).width;
    ctx.fillText(stats.type.name, pad + 28, y + 70);
    font(ctx, 29, 540);
    ctx.textAlign = "right";
    ctx.fillText(fit(ctx, stats.type.why, inner - 28 * 3 - nameWide), pad + inner - 28, y + 68);
    ctx.textAlign = "left";
  }

  font(ctx, 29, 560);
  ctx.fillStyle = t.soft;
  const maker = "Made with Dogear for AO3";
  ctx.fillText(maker, pad, foot);
  const book = compare(stats.words);
  if (book) {
    ctx.textAlign = "right";
    sized(ctx, book, pad + inner, foot, inner - ctx.measureText(maker).width - 40, 29, 21, 560);
    ctx.textAlign = "left";
  }

  // The folded corner, with a plain colour behind it: see-through corners turn black on some sites.
  ctx.fillStyle = t.plain;
  ctx.beginPath();
  ctx.moveTo(W - ear, 0); ctx.lineTo(W, 0); ctx.lineTo(W, ear); ctx.closePath();
  ctx.fill();
  ctx.save();
  ctx.shadowColor = "rgb(0 0 0 / .3)";
  ctx.shadowBlur = 26;
  ctx.shadowOffsetX = -8;
  ctx.shadowOffsetY = 10;
  ctx.fillStyle = t.under;
  ctx.beginPath();
  ctx.moveTo(W - ear, 0); ctx.lineTo(W, ear); ctx.lineTo(W - ear + 16, ear); ctx.quadraticCurveTo(W - ear, ear, W - ear, ear - 16); ctx.closePath();
  ctx.fill();
  ctx.restore();
  if (t.stripes) {
    // Stripes run along the fold, over the same shape.
    const n = t.stripes.length;
    ctx.save();
    ctx.clip();
    ctx.translate(W - ear, ear);
    ctx.rotate(Math.PI / 4);
    const deep = ear / Math.SQRT2 / n;
    t.stripes.forEach((c, i) => { ctx.fillStyle = c; ctx.fillRect(-ear, -(i + 1) * deep - 0.5, ear * 2, deep + 1); });
    ctx.restore();
  }
}

export function dark(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
  return r * 0.299 + g * 0.587 + b * 0.114 < 140;
}
