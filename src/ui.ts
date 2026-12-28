import css from "./ui.css";

/** Dogear draws inside shadow roots, so AO3 skins can't break it and it can't break them. */
export function island(tag: "span" | "div", name: string) {
  const host = document.createElement(tag);
  host.className = `dogear-${name}`;
  const root = host.attachShadow({ mode: "open" });
  const style = document.createElement("style");
  style.textContent = css;
  const box = document.createElement("div");
  box.className = name;
  root.append(style, box);
  return { host, box };
}

type Child = Node | string | null | false;
export function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, unknown> = {}, ...children: Child[]) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.filter((c): c is Node | string => !!c));
  return node as HTMLElementTagNameMap[K];
}
export const button = (text: string, onclick: () => void, className = "") => el("button", { type: "button", className, onclick }, text);

const SVG = "http://www.w3.org/2000/svg";
/** The mark: a page with its corner folded down. */
export function fold() {
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("viewBox", "0 0 16 16");
  svg.setAttribute("aria-hidden", "true");
  for (const [d, name] of [["M3 1.5h6.5L13.5 5.5v9H3z", "leaf"], ["M9.5 1.5v4h4z", "fold"]] as const) {
    const path = document.createElementNS(SVG, "path");
    path.setAttribute("d", d);
    path.setAttribute("class", name);
    svg.append(path);
  }
  return svg;
}
