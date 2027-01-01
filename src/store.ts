import { cleanWork, isWorkId, type Work } from "./work";

const KEY = "work:";
const SETTINGS = "settings";

export type Look = "show" | "fade" | "hide";
export interface Settings {
  /** How finished stories look in lists. */
  finished: Look;
  /** How stories marked "Not for me" look in lists. */
  skipped: Look;
  /** Fade stories that are only known from the AO3 history. */
  fadeOpened: boolean;
  /** Mark a story as finished when its last line is reached. */
  auto: boolean;
  /** Fandoms, pairings and tags kept off the card. */
  offCard: string[];
  /** Let the card show explicit tags. */
  spicy: boolean;
  theme: string;
}
export const defaults: Settings = {
  finished: "fade", skipped: "hide", fadeOpened: true, auto: true, offCard: [], spicy: false, theme: "midnight",
};

export const loadSettings = async (): Promise<Settings> => {
  const got = await chrome.storage.local.get(SETTINGS);
  return { ...defaults, ...(got[SETTINGS] as Partial<Settings> | undefined) };
};
export const saveSettings = async (change: Partial<Settings>) =>
  chrome.storage.local.set({ [SETTINGS]: { ...(await loadSettings()), ...change } });

export async function loadWorks(ids: string[]): Promise<Map<string, Work>> {
  const got = await chrome.storage.local.get(ids.map((id) => KEY + id));
  return new Map(Object.values(got).map((v) => cleanWork(v)).map((w) => [w.id, w]));
}
export const loadWork = async (id: string) => (await loadWorks([id])).get(id) ?? null;
export const saveWorks = (works: Work[]) => chrome.storage.local.set(Object.fromEntries(works.map((w) => [KEY + w.id, w])));
export const saveWork = (work: Work) => saveWorks([work]);
export const removeWork = (id: string) => chrome.storage.local.remove(KEY + id);
export async function allWorks(): Promise<Work[]> {
  const got = await chrome.storage.local.get(null);
  return Object.entries(got).filter(([k]) => k.startsWith(KEY)).map(([, v]) => cleanWork(v));
}
export const clearWorks = async () => chrome.storage.local.remove((await allWorks()).map((w) => KEY + w.id));

/** Calls back when stories or settings change, in this tab or another one. */
export function onChange(call: (ids: Set<string>, settings: boolean) => void) {
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "local") return;
    const keys = Object.keys(changes);
    call(new Set(keys.filter((k) => k.startsWith(KEY)).map((k) => k.slice(KEY.length))), keys.includes(SETTINGS));
  });
}

export const makeBackup = (works: Work[]) => JSON.stringify({ app: "dogear", version: 1, works });
/** Reads a backup file. Throws when it isn't one. */
export function readBackup(json: string): Work[] {
  const data = JSON.parse(json) as { app?: unknown; works?: unknown };
  if (data?.app !== "dogear" || !Array.isArray(data.works)) throw new Error("Not a Dogear backup");
  return data.works.map(cleanWork).filter((w) => isWorkId(w.id));
}
/** Joins a backup with what's here. The newest copy of a story wins, and no finished date or note is lost. */
export function mergeWorks(mine: Work[], incoming: Work[]): Work[] {
  const here = new Map(mine.map((w) => [w.id, w]));
  return incoming.map((theirs) => {
    const ours = here.get(theirs.id);
    if (!ours) return theirs;
    const reads = new Map([...ours.reads, ...theirs.reads].map((r) => [r.at, r]));
    const newest = theirs.updatedAt > ours.updatedAt ? theirs : ours;
    return {
      ...newest,
      reads: [...reads.values()].sort((a, b) => a.at - b.at),
      opened: Math.max(ours.opened ?? 0, theirs.opened ?? 0) || null,
      note: newest.note || ours.note || theirs.note,
    };
  });
}
