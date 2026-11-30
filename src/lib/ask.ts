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

export type Period = "morning" | "afternoon" | "evening" | "night";
export function periodOf(now: Date): Period {
  const h = now.getHours();
  return h >= 5 && h < 12 ? "morning" : h >= 12 && h < 17 ? "afternoon" : h >= 17 && h < 21 ? "evening" : "night";
}
/* What suits each part of the day, best first, and what would feel out of place in it. */
const SUITS: Record<Period, { want: Mood[]; not: Mood[] }> = {
  morning: { want: ["daylight", "polished", "crisp", "vigor"], not: ["afterdark", "fireside"] },
  afternoon: { want: ["unhurried", "daylight", "crisp", "vigor", "polished"], not: ["afterdark", "fireside"] },
  evening: { want: ["rendezvous", "blacktie", "afterdark", "fireside"], not: ["vigor", "crisp", "daylight"] },
  night: { want: ["afterdark", "rendezvous", "fireside", "blacktie"], not: ["daylight", "crisp", "vigor"] },
};

/** The bottle to reach for now. Scents made for the hour come before ones that merely cope with it, and it changes each day. */
export function wearNow(items: Item[], now: Date): { item: Item; mood: Mood; period: Period } | null {
  const period = periodOf(now), { want, not } = SUITS[period];
  const own = items.filter((i) => i.shelf === "cabinet" && (i.rating === 0 || i.rating >= 3)).sort((a, b) => (a.id < b.id ? -1 : 1));
  // The day turns over at 5 AM local time, so one night keeps one answer past midnight.
  const d = new Date(now.getTime() - 5 * 3_600_000);
  const day = Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000);
  const made = (i: Item) => !moodsOf(i).some((m) => not.includes(m));
  for (const pool of [own.filter(made), own]) for (const mood of want) {
    const fits = pool.filter((i) => moodsOf(i).includes(mood));
    if (fits.length) return { item: fits[day % fits.length], mood, period };
  }
  return null;
}
