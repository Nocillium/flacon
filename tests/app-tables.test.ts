import { readFileSync, writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { askFor, wearNow } from "@/lib/ask";
import { DUPE_TABLES, PAIRED, dupeOf, knownDupes } from "@/lib/dupes";
import { merge } from "@/lib/merge";
import { TABLES, classify, moodsOf } from "@/lib/scent";
import { normalize } from "@/lib/text";
import type { Cabinet, Item } from "@/lib/types";
import { ROWS } from "./rows.mjs";

// The Android app files scents and names dupes from the same tables as the website, and its tests check it reaches
// the same answers as these. After changing scent.ts, dupes.ts or ask.ts, run: npm run app:tables
const write = import.meta.env.MODE === "app-tables";
const same = (file: string, value: unknown) => {
  const fresh = JSON.stringify(value, null, 1) + "\n";
  if (write) writeFileSync(file, fresh);
  expect(readFileSync(file, "utf8"), `${file} is out of date: run npm run app:tables`).toBe(fresh);
};

describe("the Android app's copies", () => {
  it("tables are current", () => same("mobile/assets/tables.json", { scent: TABLES, dupes: DUPE_TABLES }));

  it("expected answers are current", () => {
    const item = (r: (typeof ROWS)[number], i: number, over: Partial<Item> = {}): Item => ({
      id: `r${i}`, name: r.name, house: r.house, audience: r.audience as Item["audience"], year: r.year, concentration: r.concentration as Item["concentration"], notes: r.notes, hint: null, photo: null, source: null,
      shelf: "cabinet", moods: null, rating: 0, addedAt: i, updatedAt: i, removed: false, ...over,
    });
    const items = ROWS.map((r, i) => item(r, i));
    const cab: Cabinet = { profile: { audience: "f", loves: ["citrus", "wood"], updatedAt: 1 }, items: items.slice(0, 12).map((i, n) => ({ ...i, rating: n % 6, shelf: n % 4 ? "cabinet" : "coveted" })), worn: [] };
    const hours = [2026, 2027].flatMap((y) => [0, 4, 6, 9, 13, 18, 22].map((h) => new Date(y, 4, 17 + (h % 5), h, 30)));
    same("mobile/test/expected.json", {
      classify: ROWS.map((r) => ({ notes: r.notes, concentration: r.concentration, ...classify(r.notes, (r.concentration ?? undefined) as NonNullable<Item["concentration"]> | undefined) })),
      dupes: [...PAIRED.flatMap(({ original, dupe }) => [dupe, original]), { name: "Club De Nuit Intense Man EDT", house: "Armaf Perfumes" }, { name: "Sauvage", house: "Christian Dior" }, { name: "Y EDP", house: "YSL" }]
        .map((f) => ({ ...f, of: dupeOf(f), dupes: knownDupes(f) })),
      normalize: ["Acqua di Giò", "N°5", "No. 5 L'Eau", "Ombré Leather", "Angels’ Share", "CHANEL  Nº 19", "Baccarat Rouge 540"].map((s) => [s, normalize(s)]),
      ask: askFor(cab),
      wear: hours.map((d) => ({ at: [d.getFullYear(), d.getMonth() + 1, d.getDate(), d.getHours(), d.getMinutes()], pick: wearNow(items.slice(0, 30), d)?.item.id ?? null, moods: items.slice(0, 5).map(moodsOf) })),
      merge: merge(
        { profile: null, items: [items[0], { ...items[1], updatedAt: 9 }], worn: [{ day: "2026-12-01", ref: "a", name: "A", house: "H", updatedAt: 2 }, { day: "2026-12-02", ref: "b", name: "B", house: "H", updatedAt: 1 }] },
        { profile: { audience: "m", loves: [], updatedAt: 3 }, items: [{ ...items[0], rating: 4, updatedAt: 5 }, items[1]], worn: [{ day: "2026-12-01", ref: "", name: "", house: "", updatedAt: 3 }] },
      ),
    });
  });
});
