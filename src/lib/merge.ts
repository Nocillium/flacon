import type { Cabinet, Item } from "./types";

/** Last write wins per item. Commutative and idempotent, so devices converge in any order. */
export function merge(a: Cabinet, b: Cabinet): Cabinet {
  const items = new Map<string, Item>();
  for (const item of [...a.items, ...b.items]) {
    const held = items.get(item.id);
    if (!held || newer(item, held)) items.set(item.id, item);
  }
  const profile = !a.profile ? b.profile : !b.profile ? a.profile : newer(b.profile, a.profile) ? b.profile : a.profile;
  return { profile, items: [...items.values()].sort((x, y) => (x.id < y.id ? -1 : 1)) };
}

function newer<T extends { updatedAt: number }>(x: T, y: T) {
  if (x.updatedAt !== y.updatedAt) return x.updatedAt > y.updatedAt;
  return JSON.stringify(x) > JSON.stringify(y); // arbitrary but stable tie-break
}
