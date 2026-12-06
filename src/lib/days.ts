import type { Worn } from "./types";

/** A day as the wearer's own calendar names it, never shifted by time zones: "2026-12-06". */
export const dayKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const monthKey = (year: number, month: number) => `${year}-${String(month + 1).padStart(2, "0")}`;

/** The weeks of a month, blanks (null) before the 1st and after the last day. firstDay: 1 = Monday ... 7 = Sunday. */
export function monthGrid(year: number, month: number, firstDay = 7): (Date | null)[][] {
  const lead = (new Date(year, month, 1).getDay() - (firstDay % 7) + 7) % 7;
  const days = new Date(year, month + 1, 0).getDate();
  const cells: (Date | null)[] = [...Array(lead).fill(null), ...Array.from({ length: days }, (_, i) => new Date(year, month, i + 1))];
  while (cells.length % 7) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, w) => cells.slice(w * 7, w * 7 + 7));
}

/** Days actually worn (cleared days left out), keyed by day. */
export const wornDays = (worn: Worn[]) => new Map(worn.filter((w) => w.ref).map((w) => [w.day, w]));

/** What was worn most in a stretch of days ("2026-12" for a month), most first; ties by name. */
export function tally(worn: Worn[], prefix: string) {
  const n = new Map<string, { ref: string; name: string; house: string; days: number }>();
  for (const w of worn) {
    if (!w.ref || !w.day.startsWith(prefix)) continue;
    const t = n.get(w.ref) ?? { ref: w.ref, name: w.name, house: w.house, days: 0 };
    t.days++;
    n.set(w.ref, t);
  }
  return [...n.values()].sort((a, b) => b.days - a.days || a.name.localeCompare(b.name));
}

/** The day each fragrance was last worn on or before today. */
export function lastWorn(worn: Worn[]) {
  const last = new Map<string, string>();
  for (const w of worn) if (w.ref && (last.get(w.ref) ?? "") < w.day) last.set(w.ref, w.day);
  return last;
}
