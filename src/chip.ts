import { loadWork, removeWork, saveWork } from "./store";
import { button, el, fold, island } from "./ui";
import { count, day, finish, isComplete, newChapters, refresh, resumeUrl, startWork, type Facts, type Work } from "./work";

export function label(work: Work | null, posted: number): string {
  if (!work) return "";
  const fresh = newChapters(work, posted);
  if (fresh) return count(fresh, "new chapter");
  const last = work.reads.at(-1);
  if (work.state === "finished") return `${isComplete(work) ? "Finished" : "Caught up"}${last ? ` ${day(last.at)}` : ""}`;
  if (work.state === "skip") return "Not for me";
  if (work.state === "reading") {
    const at = work.place;
    if (!at) return "Reading";
    return posted > 1 ? `At chapter ${at.chapter} of ${posted}` : `${Math.max(1, Math.round(at.done * 100))}% read`;
  }
  return work.opened ? `Opened ${day(work.opened)}` : "";
}

/** The folded-corner button with its menu. Used in lists and on the story's page. */
export function makeChip(facts: Facts, nav = false) {
  const { host, box } = island("span", "chip");
  let work: Work | null = null;
  let menu: HTMLElement | null = null;
  const main = el("button", { type: "button" });
  main.setAttribute("aria-haspopup", "true");
  box.append(main);

  const change = async (edit: (w: Work) => Work) => {
    close();
    const now = (await loadWork(facts.id)) ?? startWork(facts);
    await saveWork({ ...edit(refresh(now, facts)), updatedAt: Date.now() });
  };
  const forget = async () => {
    close();
    // Keep the AO3 visit date: the reader is clearing their own mark, not their history.
    const now = await loadWork(facts.id);
    if (now?.opened) await saveWork({ ...startWork(facts), opened: now.opened });
    else await removeWork(facts.id);
  };
  const outside = (e: Event) => { if (!e.composedPath().includes(host)) close(); };
  function close(focus = false) {
    menu?.remove();
    menu = null;
    main.setAttribute("aria-expanded", "false");
    host.closest(".blurb")?.classList.remove("dogear-open");
    document.removeEventListener("pointerdown", outside, true);
    if (focus) main.focus();
  }
  function open() {
    const items: HTMLElement[] = [];
    const state = work?.state ?? "new";
    const fresh = work ? newChapters(work, facts.posted) : 0;
    if (work?.place && !nav) items.push(el("a", { href: resumeUrl(work) }, "Go to my line"));
    if (state !== "finished" || fresh) {
      items.push(button(facts.planned !== null && facts.posted >= facts.planned ? "Mark as finished" : "Mark as caught up", () => void change((w) => finish(w))));
    }
    if (state !== "skip") items.push(button("Not for me", () => void change((w) => ({ ...w, state: "skip", place: null }))));
    if (state !== "new") items.push(button("Clear my mark", () => void forget()));
    menu = el("div", { className: "menu" }, ...items);
    menu.addEventListener("keydown", (e) => {
      const at = items.indexOf((host.shadowRoot!.activeElement ?? items[0]) as HTMLElement);
      if (e.key === "ArrowDown") items[(at + 1) % items.length]!.focus();
      else if (e.key === "ArrowUp") items[(at - 1 + items.length) % items.length]!.focus();
      else if (e.key === "Escape") close(true);
      else return;
      e.preventDefault();
      e.stopPropagation();
    });
    box.append(menu);
    main.setAttribute("aria-expanded", "true");
    host.closest(".blurb")?.classList.add("dogear-open");
    document.addEventListener("pointerdown", outside, true);
    items[0]?.focus();
  }
  main.addEventListener("click", () => (menu ? close() : open()));

  const draw = (next: Work | null) => {
    work = next;
    const text = label(work, facts.posted);
    box.className = [
      "chip",
      nav && "nav",
      !text && "new",
      text && work?.state === "new" && "opened",
      work && newChapters(work, facts.posted) > 0 && "fresh",
    ].filter(Boolean).join(" ");
    main.replaceChildren(fold(), ...(text || nav ? [text || "Mark"] : []));
    main.setAttribute("aria-label", `Dogear: ${text || "mark this story"}`);
    main.title = text ? "" : "Mark this story";
  };
  draw(null);
  return { host, draw };
}
