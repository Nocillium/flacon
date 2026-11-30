import { MOOD_KEYS, accordsOf, moodsOf, topAccords, type Accord, type Mood } from "./scent";
import { scentKey } from "./text";
import type { Audience, Cabinet, Item } from "./types";

/** What the suggestions service is told about someone: no more than it needs. */
export type Ask = { audience: Audience; anchors: { name: string; house: string }[]; loves: Accord[]; gaps: Mood[] };
export type Pick = { ref: string; name: string; house: string; why: string };
export type Suggestions = { kin: Pick[]; gaps: { mood: Mood; picks: Pick[] }[]; down: boolean };

const weight = (i: Item) => (i.rating ? i.rating : i.shelf === "cabinet" ? 3 : 2.5);

export function askFor(c: Cabinet): Ask {
  const live = c.items.filter((i) => !i.removed);
  const liked = live.filter((i) => i.rating === 0 || i.rating >= 3).sort((a, b) => weight(b) - weight(a) || b.addedAt - a.addedAt);
  const covered = new Set(live.filter((i) => i.shelf === "cabinet").flatMap(moodsOf));
  const stated = c.profile?.loves ?? [];
  const learned = liked.slice(0, 5).flatMap((i) => topAccords(accordsOf(i.notes), 1).map((a) => a.key));
  return {
    audience: c.profile?.audience ?? "u",
    anchors: liked.slice(0, 3).map(({ name, house }) => ({ name, house })),
    loves: [...new Set([...stated, ...learned])].slice(0, 3),
    gaps: MOOD_KEYS.filter((m) => !covered.has(m)).slice(0, 3),
  };
}

/** Drops anything already held, so a list fetched earlier stays correct as shelves change. */
export function unheld(s: Suggestions, items: Item[]): Suggestions {
  const held = new Set(items.map(scentKey));
  const keep = (p: Pick) => !held.has(scentKey(p));
  return { ...s, kin: s.kin.filter(keep).slice(0, 9), gaps: s.gaps.map((g) => ({ ...g, picks: g.picks.filter(keep).slice(0, 4) })).filter((g) => g.picks.length) };
}

/** The bottle to reach for at this hour: filed for it, not disliked, and a different one each day. */
export function wearNow(items: Item[], now: Date): { item: Item; mood: Mood } | null {
  const h = now.getHours();
  const order: Mood[] = h >= 5 && h < 12 ? ["daylight", "polished", "crisp"] : h >= 12 && h < 17 ? ["unhurried", "daylight", "crisp"] : h >= 17 && h < 21 ? ["rendezvous", "afterdark", "blacktie"] : ["afterdark", "fireside", "rendezvous"];
  const day = Math.floor(now.getTime() / 86_400_000);
  for (const mood of order) {
    const fits = items.filter((i) => i.shelf === "cabinet" && moodsOf(i).includes(mood) && (i.rating === 0 || i.rating >= 3));
    if (fits.length) return { item: fits[day % fits.length], mood };
  }
  return null;
}
