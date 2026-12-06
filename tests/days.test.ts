import { describe, expect, it } from "vitest";
import { dayKey, lastWorn, monthGrid, tally, wornDays } from "@/lib/days";
import { merge } from "@/lib/merge";
import { CabinetSchema, type Worn } from "@/lib/types";

const w = (day: string, ref: string, updatedAt = 1, name = ref.toUpperCase()): Worn => ({ day, ref, name, house: "H", updatedAt });

describe("wear calendar", () => {
  it("names days in local time, padded", () => {
    expect(dayKey(new Date(2026, 0, 5, 23, 59))).toBe("2026-01-05");
    expect(dayKey(new Date(2026, 11, 31, 0, 1))).toBe("2026-12-31");
  });
  it("lays a month out in whole weeks from the locale's first day", () => {
    const sun = monthGrid(2026, 11, 7), mon = monthGrid(2026, 11, 1); // 1 December 2026 is a Tuesday
    expect(sun[0].slice(0, 2)).toEqual([null, null]); expect(sun[0][2]?.getDate()).toBe(1);
    expect(mon[0][0]).toBeNull(); expect(mon[0][1]?.getDate()).toBe(1);
    for (const g of [sun, mon]) { expect(g.every((wk) => wk.length === 7)).toBe(true); expect(g.flat().filter(Boolean)).toHaveLength(31); }
    expect(monthGrid(2026, 1, 1).flat().filter(Boolean)).toHaveLength(28); // February 2026 starts on a Sunday
    expect(monthGrid(2026, 1, 1)[0].filter(Boolean)).toHaveLength(1);
  });
  it("keeps one fragrance per day, the latest choice winning on every device", () => {
    const a = { profile: null, items: [], worn: [w("2026-12-01", "a", 1), w("2026-12-02", "b", 5)] };
    const b = { profile: null, items: [], worn: [w("2026-12-01", "c", 2), w("2026-12-02", "", 3, "")] };
    const m = merge(a, b);
    expect(m).toEqual(merge(b, a));
    expect(m.worn.map((x) => x.ref)).toEqual(["c", "b"]);
    expect([...wornDays(merge(a, { ...b, worn: [w("2026-12-02", "", 9, "")] }).worn).keys()]).toEqual(["2026-12-01"]); // cleared later wins
  });
  it("loads lists saved before the calendar existed", () => {
    const old = CabinetSchema.parse({ profile: null, items: [] });
    expect(old.worn).toEqual([]);
    expect(merge({ profile: null, items: [] }, old).worn).toEqual([]);
    expect(CabinetSchema.safeParse({ profile: null, items: [], worn: [w("6 Dec", "a")] }).success).toBe(false);
  });
  it("counts the month's favourites and when each was last worn", () => {
    const worn = [w("2026-11-30", "a"), w("2026-12-01", "a"), w("2026-12-02", "b"), w("2026-12-03", "b"), w("2026-12-04", "a"), w("2026-12-05", "", 2, "")];
    expect(tally(worn, "2026-12").map((t) => [t.ref, t.days])).toEqual([["a", 2], ["b", 2]]);
    expect(tally(worn, "2026-11")).toHaveLength(1);
    expect(Object.fromEntries(lastWorn(worn))).toEqual({ a: "2026-12-04", b: "2026-12-03" });
  });
});
