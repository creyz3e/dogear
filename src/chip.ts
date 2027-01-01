import { loadWork, removeWork, saveWork } from "./store";
import { button, el, fold, island } from "./ui";
import { count, day, finish, isBlank, isComplete, newChapters, NOTE_MAX, refresh, resumeUrl, startWork, type Facts, type Work } from "./work";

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

/** The reader's note, shown with the story. */
export function makeNote() {
  const { host, box } = island("div", "note");
  const text = el("span", {});
  box.append(el("strong", {}, "Your note"), text);
  const draw = (work: Work | null) => {
    text.textContent = work?.note ?? "";
    host.hidden = !work?.note;
  };
  draw(null);
  return { host, draw };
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
    const next = { ...edit(refresh(now, facts)), updatedAt: Date.now() };
    await (isBlank(next) ? removeWork(facts.id) : saveWork(next));
  };
  // The AO3 visit date and the note stay: the reader is clearing their mark, not those.
  const forget = () => change((w) => ({ ...startWork(facts), opened: w.opened, note: w.note, kudosAsked: w.kudosAsked }));
  const outside = (e: Event) => { if (!e.composedPath().includes(host)) close(); };
  /** Saves a half-typed note when the reader clicks somewhere else. */
  let leave: (() => void) | null = null;
  function close(focus = false) {
    const save = leave;
    leave = null;
    menu?.remove();
    menu = null;
    main.setAttribute("aria-expanded", "false");
    host.closest(".blurb")?.classList.remove("dogear-open");
    document.removeEventListener("pointerdown", outside, true);
    if (focus) main.focus();
    save?.();
  }
  function show(next: HTMLElement) {
    menu?.remove();
    menu = next;
    menu.style.translate = "";
    box.append(menu);
    // Near the edge of a small screen, move the menu back into view.
    const { left, right } = menu.getBoundingClientRect();
    const over = Math.max(0, right - document.documentElement.clientWidth + 8);
    const shift = left - over < 8 ? 8 - left : -over;
    if (shift) menu.style.translate = `${shift}px`;
  }
  function write() {
    const before = work?.note ?? "";
    const input = el("textarea", { value: before, maxLength: NOTE_MAX, rows: 3, placeholder: "Why you stopped, what you loved…" });
    input.setAttribute("aria-label", "Your note");
    const save = (skip = false) => {
      const note = input.value.trim();
      leave = null;
      close(true);
      if (skip) void change((w) => ({ ...w, note, state: "skip", place: null }));
      else if (note !== before) void change((w) => ({ ...w, note }));
    };
    const form = el("div", { className: "menu write" }, input,
      el("div", {}, button("Save", () => save(), "main"), work?.state !== "skip" && button("Save as not for me", () => save(true))));
    form.addEventListener("keydown", (e) => {
      // AO3's own shortcuts shouldn't react to typing here.
      e.stopPropagation();
      if (e.key === "Escape") { leave = null; close(true); }
      else if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) save();
    });
    show(form);
    leave = () => save();
    input.focus();
    input.setSelectionRange(before.length, before.length);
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
    items.push(button(work?.note ? "Edit note" : "Add a note", write));
    if (state !== "new") items.push(button("Clear my mark", () => void forget()));
    const list = el("div", { className: "menu" }, ...items);
    list.addEventListener("keydown", (e) => {
      const at = items.indexOf((host.shadowRoot!.activeElement ?? items[0]) as HTMLElement);
      if (e.key === "ArrowDown") items[(at + 1) % items.length]!.focus();
      else if (e.key === "ArrowUp") items[(at - 1 + items.length) % items.length]!.focus();
      else if (e.key === "Escape") close(true);
      else return;
      e.preventDefault();
      e.stopPropagation();
    });
    show(list);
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
