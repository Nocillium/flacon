import { describe, expect, it } from "vitest";
import { PAIRED, dupeOf, knownDupes, knownOriginal } from "@/lib/dupes";
import { merge } from "@/lib/merge";
import { ItemSchema } from "@/lib/types";

const of = (house: string, name: string, own?: string) => dupeOf({ house, name, dupeOf: own });
describe("dupes", () => {
  it.each([
    ["Armaf", "Club de Nuit Intense Man", "Creed Aventus"], ["armaf", "Club De Nuit Intense Man EDT", "Creed Aventus"], ["Armaf", "Armaf Club de Nuit Intense Man", "Creed Aventus"],
    ["Afnan", "9pm", "Jean Paul Gaultier Ultra Male"], ["Afnan Perfumes", "9 PM Eau de Parfum", "Jean Paul Gaultier Ultra Male"], ["Lattafa Perfumes", "Khamrah", "Kilian Angels' Share"],
    ["Lattafa", "Bade’e Al Oud Oud for Glory", "Initio Oud for Greatness"], ["Fragrance World", "Liquid Brun", "Parfums de Marly Althaïr"],
  ])("%s %s is a dupe of %s", (h, n, o) => expect(of(h, n)).toBe(o));
  it.each([["Armaf", "Club de Nuit Precieux"], ["Afnan", "9 PM Rebel"], ["Afnan", "9 AM"], ["Lattafa", "Khamrah Qahwa"], ["Lattafa", "Asad Elixir"], ["Lattafa", "Yara"], ["Creed", "Aventus"], ["", "Asad"], ["Zara", "Asad"]])(
    "%s %s is not called one", (h, n) => expect(of(h, n)).toBeNull());
  it("lets the owner overrule it both ways", () => {
    expect(of("Armaf", "Club de Nuit Intense Man", "")).toBeNull();
    expect(of("Armaf", "Club de Nuit Intense Man", "Something Else")).toBe("Something Else");
    expect(of("Nobody", "Nothing", "Creed Aventus")).toBe("Creed Aventus");
  });
  it("lists an original's dupes, each once, and not on its flankers", () => {
    expect(knownDupes({ house: "Creed", name: "Aventus" })).toContain("Armaf Club de Nuit Intense Man");
    expect(knownDupes({ house: "Christian Dior", name: "Sauvage" })).toContain("Armaf Ventana");
    expect(knownDupes({ house: "Dior", name: "Sauvage Parfum" })).toEqual([]);
    expect(knownDupes({ house: "Creed", name: "Aventus" }).length).toBe(new Set(knownDupes({ house: "Creed", name: "Aventus" })).size);
  });
  it("never contradicts itself", () => {
    const seen = new Map<string, string>();
    for (const { original, dupe } of PAIRED) {
      const k = `${dupe.house}|${dupe.name}`;
      expect(seen.has(k), k).toBe(false); seen.set(k, "");
      expect(knownOriginal(dupe), k).toBeTruthy(); expect(knownOriginal(original), k).toBeNull();
    }
  });
  it("survives saving and syncing, and old saved items still load", () => {
    const old = { id: "x", name: "A", house: "B", audience: null, year: null, concentration: null, notes: { top: [], heart: [], base: [] }, hint: null, photo: null, source: null, shelf: "cabinet", moods: null, rating: 0, addedAt: 1, updatedAt: 1, removed: false };
    const a = ItemSchema.parse(old), b = ItemSchema.parse({ ...old, dupeOf: "Creed Aventus", updatedAt: 2 });
    expect(merge({ profile: null, items: [a] }, { profile: null, items: [b] }).items[0].dupeOf).toBe("Creed Aventus");
    expect(ItemSchema.safeParse({ ...old, dupeOf: "x".repeat(121) }).success).toBe(false);
  });
});

// The welcome hides its long wording on phones. Unscoped, that once hid every wide dialog too.
it("a class that hides welcome wording never reaches the dialogs", async () => {
  const css = (await import("node:fs")).readFileSync("src/app/globals.css", "utf8");
  expect(css).not.toMatch(/(^|[{},;]\s*)\.(wide|slim)\s*[,{]/m);
});
