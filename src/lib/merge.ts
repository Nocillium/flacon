import type { Cabinet, Item, Worn } from "./types";

/** Last write wins per item. Commutative and idempotent, so devices converge in any order. */
/** A cabinet saved before the calendar existed has no worn days. */
type Saved = Omit<Cabinet, "worn"> & { worn?: Worn[] };
export function merge(a: Saved, b: Saved): Cabinet {
  const items = new Map<string, Item>();
  for (const item of [...a.items, ...b.items]) {
    const held = items.get(item.id);
    if (!held || newer(item, held)) items.set(item.id, item);
  }
  const days = new Map<string, Worn>();
  for (const w of [...(a.worn ?? []), ...(b.worn ?? [])]) { // saved before the calendar existed: no worn at all
    const held = days.get(w.day);
    if (!held || newer(w, held)) days.set(w.day, w);
  }
  const profile = !a.profile ? b.profile : !b.profile ? a.profile : newer(b.profile, a.profile) ? b.profile : a.profile;
  return { profile, items: [...items.values()].sort((x, y) => (x.id < y.id ? -1 : 1)), worn: [...days.values()].sort((x, y) => (x.day < y.day ? -1 : 1)) };
}

function newer<T extends { updatedAt: number }>(x: T, y: T) {
  if (x.updatedAt !== y.updatedAt) return x.updatedAt > y.updatedAt;
  return JSON.stringify(x) > JSON.stringify(y); // arbitrary but stable tie-break
}
