import { PGlite } from "@electric-sql/pglite";
import { describe, expect, it } from "vitest";
import { askFor, unheld, wearNow } from "@/lib/ask";
import { reputation } from "@/lib/reputation";
import { matched, normalize } from "@/lib/text";
import { merge } from "@/lib/merge";
import { classify, moodsOf, noteAccords } from "@/lib/scent";
import { CabinetSchema, FragranceSchema, type Cabinet, type Fragrance, type Item, type Profile } from "@/lib/types";
import { Store, isKey, newKey } from "@/server/store";

import { ROWS } from "./rows.mjs";

// A fixed sample of real note lists. Only the tests use it; the app looks everything up live.
const CATALOG = ROWS.map((r) => ({ id: normalize(`${r.house} ${r.name}`).replaceAll(" ", "-"), name: r.name, house: r.house, audience: r.audience, year: r.year, concentration: r.concentration, notes: r.notes, hint: reputation(r), photo: null, source: null }) as Fragrance);
const get = (name: string, audience?: string) => CATALOG.find((f) => f.name === name && (!audience || f.audience === audience))!;
const item = (name: string, over: Partial<Item> = {}): Item => ({ ...get(name), shelf: "cabinet", moods: null, rating: 0, addedAt: 1, updatedAt: 1, removed: false, ...over });
const cab = (items: Item[], profile: Profile | null = null): Cabinet => ({ items, profile });
const n = (base: string[]) => ({ top: [], heart: [], base });

describe("classifier", () => {
  it("knows every note in the catalog", () => {
    expect(CATALOG.flatMap((f) => Object.values(f.notes).flat()).filter((x) => !noteAccords(x))).toEqual([]);
  });
  it("files every catalog fragrance somewhere, with a season", () => {
    for (const f of CATALOG) { expect(moodsOf(f).length, f.name).toBeGreaterThan(0); expect(classify(f.notes).seasons.length, f.name).toBeGreaterThan(0); }
  });
  it.each([
    ["Acqua di Giò", ["daylight", "crisp"], ["afterdark", "fireside"]],
    ["Tobacco Vanille", ["afterdark", "fireside"], ["daylight", "crisp", "vigor"]],
    ["Black Opium", ["afterdark", "rendezvous"], ["crisp", "vigor"]],
    ["Wood Sage & Sea Salt", ["crisp"], ["afterdark"]],
    ["Invictus", ["vigor"], ["fireside"]],
    ["Santal 33", ["polished"], ["vigor"]],
  ])("%s", (name, yes, no) => {
    const m = moodsOf(get(name));
    for (const y of yes) expect(m).toContain(y);
    for (const x of no) expect(m).not.toContain(x);
  });
  it("leaves unknown notes unfiled instead of guessing", () => expect(classify(n(["zzz"])).moods).toEqual([]));
  it("handles case, accents and plurals", () => {
    expect(noteAccords("Sea Notes")).toEqual({ aquatic: 1 });
    expect(noteAccords("Lily of the Valley")).toEqual({ floral: 1 });
    expect(noteAccords("Vétiver")).toEqual({ wood: 1 });
  });
  it("puts the user's filing first", () => expect(moodsOf(item("Eros", { moods: ["vigor"] }))).toEqual(["vigor"]));
});

describe("catalog", () => {
  it("has valid records and unique ids", () => {
    for (const f of CATALOG) FragranceSchema.parse(f);
    expect(new Set(CATALOG.map((f) => f.id)).size).toBe(CATALOG.length);
  });
});

describe("search matching", () => {
  it("reads every spelling of N°5", () => expect(new Set(["N°5", "No. 5", "no 5", "N 5", "n5"].map(normalize)).size).toBe(1));
  it("leaves numbers inside words alone", () => expect(normalize("Piano 5")).toBe("piano 5"));
  it.each([
    ["club de nuit precioux", "Club de Nuit Precieux Armaf", 4],
    ["khamra", "Khamrah Lattafa", 1],
    ["acqua di gio", "Acqua di Giò Giorgio Armani", 3],
    ["eros", "Euros Other", 0], // short words must match exactly
    ["dior", "Sauvage Dior", 1],
  ])("%s in %s", (q, text, count) => expect(matched(q, text)).toBe(count));
});

describe("suggestions", () => {
  const p = (audience: "m" | "f" | "u"): Profile => ({ audience, loves: ["citrus"], updatedAt: 1 });
  it("asks from what is liked and leaves out what is not", () => {
    const a = askFor(cab([item("Eros", { rating: 1 }), item("Code", { rating: 5 }), item("Khamrah", { shelf: "coveted" })], p("m")));
    expect(a.anchors.map((x) => x.name)).toEqual(["Code", "Khamrah"]);
    expect(a.audience).toBe("m");
    expect(a.loves[0]).toBe("citrus");
  });
  it("asks for moods the cabinet lacks", () => expect(askFor(cab([item("Tobacco Vanille")], p("m"))).gaps).toContain("daylight"));
  it("ignores removed items", () => expect(askFor(cab([item("Eros", { removed: true })], p("m"))).anchors).toEqual([]));
  it("hides what is already held, whichever source it came from", () => {
    const pick = { ref: "eros-versace", name: "Eros", house: "Versace", why: "" };
    const s = unheld({ kin: [pick], gaps: [{ mood: "vigor", picks: [pick] }], down: false }, [item("Eros")]);
    expect(s.kin).toEqual([]);
    expect(s.gaps).toEqual([]);
  });
  it("keeps to the stated preference", async () => {
    const { audienceOf } = await import("@/server/sources");
    expect(["Bleu de Chanel", "Dior Homme", "Miss Dior", "Club de Nuit Intense Man", "Womanity"].map(audienceOf)).toEqual([null, "m", "f", "m", null]);
  });
});

describe("what to wear now", () => {
  const items = [item("Acqua di Giò"), item("Tobacco Vanille")];
  it("suits the hour", () => {
    expect(wearNow(items, new Date(2026, 5, 1, 9))!.item.name).toBe("Acqua di Giò");
    expect(wearNow(items, new Date(2026, 5, 1, 22))!.item.name).toBe("Tobacco Vanille");
  });
  it("never offers a disliked or wished-for bottle", () => expect(wearNow([item("Tobacco Vanille", { rating: 1 }), item("Eros", { shelf: "coveted" })], new Date(2026, 5, 1, 22))).toBeNull());
});

describe("merge", () => {
  const a = cab([item("Eros", { updatedAt: 5, rating: 1 })]), b = cab([item("Eros", { updatedAt: 9, removed: true }), item("Code")]);
  it("takes the newest, keeps removals, commutes", () => {
    expect(merge(a, b)).toEqual(merge(b, a));
    expect(merge(a, b).items.find((i) => i.name === "Eros")!.removed).toBe(true);
    expect(merge(merge(a, b), b)).toEqual(merge(a, b));
  });
  it("breaks ties the same way from both sides", () => {
    const x = cab([item("Eros", { rating: 2 })]), y = cab([item("Eros", { rating: 4 })]);
    expect(merge(x, y)).toEqual(merge(y, x));
  });
});

describe("store on real Postgres", () => {
  const open = () => { const db = new PGlite(); return { db, store: new Store(async (t, p) => (await db.query(t, p)).rows as Record<string, unknown>[]) }; };
  it("keeps every concurrent write, and never stores the raw key", async () => {
    const { db, store } = open(); const key = newKey();
    await store.create(key);
    await Promise.all(["Eros", "Code", "Khamrah"].map((x) => store.sync(key, cab([item(x)]))));
    const end = await store.sync(key, cab([]));
    expect(end!.items.map((i) => i.name).sort()).toEqual(["Code", "Eros", "Khamrah"]);
    expect(() => CabinetSchema.parse(end)).not.toThrow();
    expect(JSON.stringify((await db.query("select * from flacon_vaults")).rows)).not.toContain(key);
  });
  it("isolates cabinets and rejects unknown keys", async () => {
    const { store } = open(); const [k1, k2] = [newKey(), newKey()];
    await store.create(k1); await store.create(k2);
    await store.sync(k1, cab([item("Eros")]));
    expect((await store.sync(k2, cab([])))!.items).toEqual([]);
    expect(await store.sync(newKey(), cab([]))).toBeNull();
    expect(await store.exists(k1)).toBe(true);
    expect(isKey("' or 1=1")).toBe(false);
  });
});

it("rejects script and non-image photo sources", () => {
  for (const src of ["javascript:alert(1)", "http://x.com/a.jpg", "data:text/html;base64,AAAA", "data:image/svg+xml;base64,AA"])
    expect(CabinetSchema.safeParse(cab([item("Eros", { photo: { src } })])).success).toBe(false);
});
