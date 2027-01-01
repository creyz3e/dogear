import type { Work } from "./work";

/** Made-up reading for the example card. */
const FANDOMS = ["Good Omens (TV)", "Harry Potter - J. K. Rowling", "Our Flag Means Death (TV)", "Stranger Things (TV 2016)", "Sherlock (TV)", "The Witcher (TV)"];
const SHIPS = ["Aziraphale/Crowley (Good Omens)", "Remus Lupin/Sirius Black", "Blackbeard | Edward Teach/Stede Bonnet", "Steve Harrington/Eddie Munson", "Sherlock Holmes/John Watson", "Geralt z Rivii | Geralt of Rivia/Jaskier | Dandelion"];
const TAGS = ["Slow Burn", "Hurt/Comfort", "Fluff", "Found Family", "Alternate Universe - Coffee Shops & Cafés"];

export function sampleWorks(from: number, to: number): Work[] {
  let seed = 11;
  const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  return Array.from({ length: 142 }, (_, n) => {
    const f = Math.min(5, Math.floor(next() ** 2.1 * 6));
    const words = Math.round(900 + next() ** 5 * 210_000 + next() * 9000);
    const at = from + next() * (to - from - 1);
    return {
      id: String(1000 + n * 37), title: "A Lantern for the Long Way Home", authors: [], fandoms: [FANDOMS[f]!], ships: [SHIPS[f]!],
      tags: TAGS.filter((_, i) => next() < 0.5 - i * 0.08), rating: "", words, posted: 1, planned: 1, state: "finished",
      readTo: 1, place: null, reads: [{ at: new Date(at).setHours(20), words }], opened: null, note: "", kudosAsked: false, updatedAt: at,
    };
  });
}
