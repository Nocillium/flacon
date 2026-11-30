import "server-only";
import { z } from "zod";
import { unstable_cache } from "next/cache";
import type { Ask, Pick, Suggestions } from "@/lib/ask";
import { reputation } from "@/lib/reputation";
import { matched, normalize, scentKey } from "@/lib/text";
import { classify, type Mood } from "@/lib/scent";
import type { Concentration, Fragrance, Photo } from "@/lib/types";

const DAY = 86_400;
const UA = "Flacon/1.0";

/** Outside services are extras. Any failure is logged and becomes null, never a broken page. */
async function getJson<T>(url: URL, schema: z.ZodType<T>, revalidate: number, headers: Record<string, string> = {}): Promise<T | null> {
  try {
    const res = await fetch(url, { headers: { "user-agent": UA, accept: "application/json", ...headers }, next: { revalidate }, signal: AbortSignal.timeout(7000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return schema.parse(await res.json());
  } catch (e) {
    console.warn(`[source] ${url.hostname}:`, e instanceof Error ? e.message.slice(0, 200) : e);
    return null;
  }
}

/* ---------- Scento Perfume API: names, notes and neighbours (free, no key) ---------- */
const SCENTO = "https://www.scento.com/api/perfume/v1";
export type Hit = { ref: string; name: string; house: string };
const Entry = z.object({ name: z.string(), house: z.string().nullish(), family: z.string().nullish(), page: z.string(), why: z.string().nullish(), shared: z.array(z.string()).nullish() });
type Entry = z.infer<typeof Entry>;
const SearchResult = z.object({ detail: z.object({ matches: z.array(Entry) }), continuation: z.string().nullish() });
const PAGE = /^https:\/\/www\.scento\.com\/perfumes\/([a-z0-9-]+)$/;
const slug = (s: string) => normalize(s).replaceAll(" ", "-");

/** Many perfumes have no page of their own there, only a record. Those resolve by name and house. */
const refOf = (e: { name: string; house?: string | null; page: string }) => PAGE.exec(e.page)?.[1] ?? slug(`${e.name} ${e.house ?? ""}`);
const hitOf = (e: Entry): Hit => ({ ref: refOf(e), name: e.name.replace(/\s*:$/, ""), house: e.house ?? "" });
const SHORT: Record<string, string> = { ysl: "Yves Saint Laurent", mfk: "Maison Francis Kurkdjian", pdm: "Parfums de Marly", jpg: "Jean Paul Gaultier", ck: "Calvin Klein", cdnim: "Club de Nuit Intense Man", br540: "Baccarat Rouge 540", adg: "Acqua di Gio" };

async function searchPage(q: string, cursor?: string) {
  const url = new URL(`${SCENTO}/search`);
  url.search = String(new URLSearchParams({ q, kind: "perfume", ...(cursor ? { continuation: cursor } : {}) }));
  return getJson(url, SearchResult, DAY);
}

/** Their search also matches notes, so ours re-ranks by name and house. */
export async function searchScento(raw: string, cursor?: string): Promise<{ hits: Hit[]; next: string | null } | null> {
  const q = raw.split(/\s+/).map((w) => SHORT[w.toLowerCase()] ?? w).join(" ");
  const words = normalize(q).split(" ");
  const rank = (es: Entry[], need: number) => es
    .map((e, i) => ({ h: hitOf(e), i, n: matched(q, `${e.name} ${e.house ?? ""}`), page: PAGE.test(e.page) ? 1 : 0 }))
    .filter((x) => x.n >= need)
    .sort((a, b) => b.n - a.n || b.page - a.page || a.i - b.i)
    .map((x) => x.h)
    .filter((h, i, all) => all.findIndex((o) => o.ref === h.ref) === i);

  const first = await searchPage(q, cursor);
  if (!first) return null;
  const hits = rank(first.detail.matches, Math.ceil(words.length / 2));
  if (cursor || hits.length || words.length === 1) return { hits, next: first.continuation ?? null };

  // Nothing answered every word. Drop the last one and let the spelling check find it among the rest.
  const stem = words.slice(0, -1).join(" ");
  const pool: Entry[] = [];
  let more: string | undefined;
  for (let i = 0; i < 5; i++) {
    const page = await searchPage(stem, more);
    pool.push(...(page?.detail.matches ?? []));
    if (!page?.continuation) break;
    more = page.continuation;
  }
  const best = Math.max(0, ...pool.map((e) => matched(q, `${e.name} ${e.house ?? ""}`)));
  return { hits: rank(pool, Math.max(1, best)).slice(0, 12), next: null };
}

const Portrait = z.object({
  detail: z.object({
    name: z.string(), house: z.string().nullish(), year: z.number().nullish(), concentration: z.string().nullish(),
    pyramid: z.object({ top: z.array(z.string()).nullish(), heart: z.array(z.string()).nullish(), base: z.array(z.string()).nullish() }).nullish(),
    notes: z.array(z.string()).nullish(),
    wears: z.object({ hours: z.array(z.string()).nullish() }).nullish(),
  }),
  scento_page: z.object({ url: z.string() }),
});
function strength(s?: string | null): Concentration | null {
  if (!s) return null;
  if (/cologne/i.test(s)) return "Cologne";
  if (/toilette/i.test(s)) return "EDT";
  if (/eau de parfum|edp/i.test(s)) return "EDP";
  return /parfum|extrait|elixir/i.test(s) ? "Parfum" : null;
}

export async function fetchScento(ref: string): Promise<Fragrance | null> {
  const data = await getJson(new URL(`${SCENTO}/perfumes/${encodeURIComponent(ref)}`), Portrait, 7 * DAY);
  if (!data) return null;
  const d = data.detail;
  const tidy = (a?: string[] | null) => (a ?? []).slice(0, 30).map((s) => s.slice(0, 60));
  const notes = d.pyramid
    ? { top: tidy(d.pyramid.top), heart: tidy(d.pyramid.heart), base: tidy(d.pyramid.base) }
    : { top: [], heart: tidy(d.notes), base: [] };
  const concentration = strength(d.concentration);

  // Their wear hours come from people who know the scent, so let them correct a missing day or night.
  const { moods } = classify(notes, concentration ?? undefined);
  const hours = d.wears?.hours ?? [];
  const hint = new Set<Mood>(moods);
  if (hours.length === 1 && hours[0] === "day") { hint.delete("afterdark"); hint.add("daylight"); }
  if (hours.length === 1 && /evening|night/.test(hours[0])) { hint.delete("daylight"); hint.add("afterdark"); }
  const page = PAGE.exec(data.scento_page.url);
  return {
    id: `scento-${ref}`, name: d.name.replace(/\s*:$/, ""), house: d.house ?? "", year: d.year ?? null, concentration, notes,
    audience: audienceOf(d.name),
    hint: reputation({ name: d.name, house: d.house ?? "" }) ?? (hint.size ? [...hint] : null),
    photo: page ? ((await pagePhotos(page[1]))[0] ?? null) : null,
    source: data.scento_page.url.startsWith("https://") ? { label: "Scento Perfume API", url: data.scento_page.url } : null,
  };
}

/* ---------- Suggestions, all live ---------- */
const Neighbours = z.object({ detail: z.object({ neighbours: z.array(Entry) }) });
const Edit = z.object({ detail: z.object({ edit: z.array(Entry) }) });
const Match = z.object({ detail: z.object({ perfumes: z.array(Entry) }) });
const OCCASION = { daylight: "everyday", crisp: "summer-days", polished: "office", unhurried: "weekend", vigor: "workout", rendezvous: "date-night", afterdark: "night-out", blacktie: "wedding", fireside: "cold-weather" } as const;
const MATERIAL: Record<string, string> = { citrus: "bergamot", aquatic: "sea notes", green: "green tea", aromatic: "lavender", fruity: "pear", floral: "rose", white: "jasmine", powdery: "iris", musk: "musk", gourmand: "vanilla", spice: "cinnamon", amber: "amber", boozy: "tobacco", wood: "sandalwood", smoke: "leather" };
const LEAN = { m: "masculine", f: "feminine", u: "shared" } as const;

const MEN = /\b(homme|men|mens|man|uomo|hombre|him|his|male|masculin|boss|king|sir)\b/;
const WOMEN = /\b(femme|women|womens|woman|donna|mujer|her|hers|elle|lady|girl|miss|mademoiselle|madame|queen|princess)\b/;
export function audienceOf(name: string): "m" | "f" | null {
  const n = normalize(name);
  return WOMEN.test(n) ? "f" : MEN.test(n) ? "m" : null;
}
/** Scento has no gender field. An explicit name decides; otherwise the family's conventional lean orders, never excludes. */
const SOFT = /Petal|White Bloom|Orchard|Powder|Velvet/, DEEP = /Wood|Smoke|Green|Spice|Oud|Amber|Citrus/;
const leans = (e: Entry, who: Ask["audience"]) => (who === "u" ? 0 : (who === "f" ? SOFT : DEEP).test(e.family ?? "") ? 1 : 0);
const opposed = (e: Entry, who: Ask["audience"]) => { const a = audienceOf(e.name); return who !== "u" && a !== null && a !== who; };
const join = (w: string[]) => (w.length < 2 ? w.join("") : `${w.slice(0, -1).join(", ")} and ${w.at(-1)}`);

export async function suggestLive(ask: Ask): Promise<Suggestions> {
  const get = async <T>(path: string, schema: z.ZodType<T>) => getJson(new URL(`${SCENTO}/${path}`), schema, 7 * DAY);
  const near = ask.anchors.map(async (a) => ((await get(`perfumes/${encodeURIComponent(slug(`${a.name} ${a.house}`))}/neighbours`, Neighbours))?.detail.neighbours ?? [])
    .map((e) => ({ e, why: `Shares ${join((e.shared ?? []).slice(0, 3)).toLowerCase() || "its structure"} with your ${a.name}.` })));
  const loved = ask.loves.map(async (l) => ((await get(`materials/match?materials=${encodeURIComponent(MATERIAL[l])}`, Match))?.detail.perfumes ?? [])
    .map((e) => ({ e, why: `Built with ${MATERIAL[l]}, a note you lean toward.` })));
  const start = ask.anchors.length + ask.loves.length ? [] : [(async () => ((await get(`edits/first-impressions?gender_lean=${LEAN[ask.audience]}`, Edit))?.detail.edit ?? []).map((e) => ({ e, why: e.why ?? "" })))()];
  const [lists, edits] = await Promise.all([
    Promise.all([...near, ...loved, ...start]),
    Promise.all(ask.gaps.map(async (mood) => ({ mood, edit: (await get(`edits/${OCCASION[mood]}?gender_lean=${LEAN[ask.audience]}`, Edit))?.detail.edit ?? [] }))),
  ]);

  const seen = new Set<string>(ask.anchors.map(scentKey));
  const houses = new Map<string, number>();
  // Only perfumes with a page of their own: those have a photo to show.
  const take = (e: Entry, why: string, perHouse: number): Pick | null => {
    const h = hitOf(e), key = scentKey(h), n = houses.get(h.house) ?? 0;
    if (!PAGE.test(e.page) || opposed(e, ask.audience) || seen.has(key) || n >= perHouse) return null;
    seen.add(key);
    houses.set(h.house, n + 1);
    return { ...h, why };
  };
  // Alternate between sources so one bottle or one note does not fill the page.
  const queues = lists.map((l) => [...l].sort((a, b) => leans(b.e, ask.audience) - leans(a.e, ask.audience)));
  const kin: Pick[] = [];
  while (kin.length < 14 && queues.some((q) => q.length)) for (const q of queues) {
    for (let x = q.shift(); x; x = q.shift()) { const p = take(x.e, x.why, 2); if (p) { kin.push(p); break; } }
  }
  houses.clear();
  const gaps = edits.map(({ mood, edit }) => ({ mood, picks: edit.map((e) => take(e, `${(e.why ?? "").split(";")[0]}.`, 3)).filter((p) => p !== null).slice(0, 6) }));
  return { kin, gaps, down: !kin.length && !gaps.some((g) => g.picks.length) };
}

/* ---------- Photos ---------- */
/** A Scento perfume page publishes link-preview images of that exact bottle: a styled scene, then a plain cut-out. */
const readPage = unstable_cache(async (ref: string): Promise<string[]> => {
  const res = await fetch(`https://www.scento.com/perfumes/${ref}`, { headers: { "user-agent": UA }, cache: "no-store", signal: AbortSignal.timeout(8000) });
  if (res.status === 404) return [];
  if (!res.ok) throw new Error(`HTTP ${res.status}`); // thrown results are not cached, so a bad minute does not last a week
  const html = await res.text();
  return [...new Set([...html.matchAll(/<meta property="og:image" content="(https:\/\/imagedelivery\.net\/[\w-]+\/[\w-]+\/(?:campaign|public))"/g)].map((m) => m[1]))].slice(0, 4);
}, ["scento-preview"], { revalidate: 7 * DAY });

async function pagePhotos(ref: string): Promise<Photo[]> {
  try {
    const all = await readPage(ref);
    return [...all.filter((s) => s.endsWith("/campaign")), ...all.filter((s) => s.endsWith("/public"))].map((src) => ({ src, credit: "Scento", href: `https://www.scento.com/perfumes/${ref}` }));
  } catch (e) {
    console.warn("[source] scento page:", e instanceof Error ? e.message : e);
    return [];
  }
}

/** Page photos for a scent known only by name, demanding the same name and house. */
async function namedPhotos(name: string, house: string): Promise<Photo[]> {
  const same = (es: Entry[]) => es.find((e) => PAGE.test(e.page) && normalize(e.name) === normalize(name) && (!house || matched(house, e.house ?? "") > 0));
  const e = same((await searchPage(`${name} ${house}`.trim()))?.detail.matches ?? []) ?? same((await searchPage(name))?.detail.matches ?? []);
  return e ? pagePhotos(refOf(e)) : [];
}

const Beauty = z.object({ products: z.array(z.object({ code: z.string(), product_name: z.string().nullish(), brands: z.string().nullish(), image_front_url: z.string().nullish(), categories_tags: z.array(z.string()).nullish() })) });
const NOT_A_BOTTLE = /\b(deo\w*|stick|gel|shower|douche|lotion|coffret|set|gift|geschenkset|balm|shampoo|soap|creme|cream|body|after|lait|mist|savon|dusch\w*)\b/;

const GENERIC = /^(\d+|\d*ml|\d*oz|eau|de|d|l|le|la|the|by|for|pour|perfume|parfum|parfums|toilette|edp|edt|cologne|spray|vaporisateur|natural|homme|men|man|femme|women|woman|unisex|fl)$/;

/** Open Beauty Facts: crowd photos under CC BY-SA. Called once per addition, never while typing. */
async function beautyPhotos(name: string, house: string): Promise<(Photo & { sure: boolean })[]> {
  const url = new URL("https://world.openbeautyfacts.org/cgi/search.pl");
  url.search = String(new URLSearchParams({ search_terms: `${name} ${house}`.trim(), search_simple: "1", action: "process", json: "1", page_size: "24", fields: "code,product_name,brands,image_front_url,categories_tags" }));
  const data = await getJson(url, Beauty, 30 * DAY);
  const want = normalize(name).split(" ");
  const brand = normalize(house).split(" ").filter((w) => w.length > 2);
  return (data?.products ?? [])
    .filter((p) => {
      const label = normalize(p.product_name ?? "");
      const have = new Set(`${label} ${normalize(p.brands ?? "")}`.split(" "));
      const tags = (p.categories_tags ?? []).join(" ").toLowerCase();
      // Demand the brand too: "Yara" or "Candy" alone would match unrelated products.
      return p.image_front_url?.startsWith("https://") && want.every((w) => have.has(w)) && (!brand.length || brand.some((w) => have.has(w))) && !NOT_A_BOTTLE.test(label) && !/deodorant|shower|shampoo|lotion/.test(tags);
    })
    .sort((a, b) => (a.product_name ?? "").length - (b.product_name ?? "").length)
    .map((p) => ({
      src: p.image_front_url!, credit: "Open Beauty Facts, CC BY-SA", href: `https://world.openbeautyfacts.org/product/${encodeURIComponent(p.code)}`,
      // "Good Girl Blush" is not "Good Girl": any unexplained word in the product name disqualifies it.
      sure: /perfum|parfum|toilette|fragrance|cologne/.test((p.categories_tags ?? []).join(" ").toLowerCase()) && normalize(p.product_name ?? "").split(" ").every((w) => want.includes(w) || brand.includes(w) || GENERIC.test(w)),
    }));
}

/** Wikimedia Commons: good bottle photos, loose search, so it feeds the picker and never applies itself. */
const Commons = z.object({ query: z.object({ pages: z.record(z.string(), z.object({
  title: z.string(),
  imageinfo: z.array(z.object({ thumburl: z.string(), descriptionurl: z.string(), extmetadata: z.object({ LicenseShortName: z.object({ value: z.string() }).optional(), Artist: z.object({ value: z.string() }).optional() }).optional() })).optional(),
})) }).optional() });

async function commonsPhotos(name: string, house: string): Promise<Photo[]> {
  const url = new URL("https://commons.wikimedia.org/w/api.php");
  url.search = String(new URLSearchParams({ action: "query", generator: "search", gsrsearch: `${house} ${name} perfume filetype:bitmap`, gsrnamespace: "6", gsrlimit: "12", prop: "imageinfo", iiprop: "url|extmetadata", iiurlwidth: "500", iiextmetadatafilter: "LicenseShortName|Artist", format: "json" }));
  const data = await getJson(url, Commons, 30 * DAY);
  const want = normalize(name).split(" ");
  const brand = normalize(house).split(" ").filter((w) => w.length > 2);
  return Object.values(data?.query?.pages ?? {}).flatMap((p) => {
    const i = p.imageinfo?.[0];
    const have = normalize(p.title).split(" ");
    if (!i || !/^https:\/\/(upload|thumb)\.wikimedia\.org\//.test(i.thumburl) || !i.descriptionurl.startsWith("https://") || !want.every((w) => have.includes(w))) return [];
    // "Alien" and "Angel" are also just words: insist the title names the house or says it is a perfume.
    if (!have.some((w) => brand.includes(w) || /^(perfume|parfum|fragrance|cologne|flacon|toilette)$/.test(w))) return [];
    const artist = (i.extmetadata?.Artist?.value ?? "").replace(/<[^>]*>/g, "").trim();
    return [{ src: i.thumburl, credit: `${artist.slice(0, 36) || "Wikimedia"}, ${i.extmetadata?.LicenseShortName?.value ?? "Commons"}`.slice(0, 80), href: i.descriptionurl }];
  });
}

/** Fragella: studio bottle photos. Only used when FRAGELLA_API_KEY is set. */
const FragellaRow = z.object({ Name: z.string(), Brand: z.string(), "Image URL": z.string().nullish(), "Image URL Transparent": z.string().nullish() });
const FragellaBody = z.union([z.array(FragellaRow), z.object({ data: z.array(FragellaRow) })]);

async function fragellaPhoto(name: string, house: string): Promise<Photo | null> {
  const key = process.env.FRAGELLA_API_KEY;
  if (!key) return null;
  const url = new URL("https://api.fragella.com/api/v1/fragrances");
  url.search = String(new URLSearchParams({ search: `${house} ${name}`, limit: "5" }));
  const body = await getJson(url, FragellaBody, DAY, { "x-api-key": key });
  const rows = !body ? [] : Array.isArray(body) ? body : body.data;
  const hit = rows.find((r) => normalize(r.Name) === normalize(name)) ?? rows.find((r) => normalize(r.Name).includes(normalize(name)));
  const src = hit?.["Image URL Transparent"] || hit?.["Image URL"];
  return src?.startsWith("https://") ? { src, credit: "Fragella", href: "https://fragella.com" } : null;
}

const bare = ({ src, credit, href }: Photo): Photo => ({ src, credit, href });

/** The photo to apply unasked: the matching page, then only a studio shot, or a product confirmed to be this perfume and not a flanker. */
export async function findPhoto(name: string, house: string): Promise<Photo | null> {
  const [own] = await namedPhotos(name, house);
  if (own) return own;
  const studio = await fragellaPhoto(name, house);
  if (studio) return studio;
  const sure = (await beautyPhotos(name, house)).find((p) => p.sure);
  return sure ? bare(sure) : null;
}

/** Everything plausible, for the person to choose from. */
export async function findPhotos(name: string, house: string): Promise<Photo[]> {
  const [own, commons, beauty] = await Promise.all([namedPhotos(name, house), commonsPhotos(name, house), beautyPhotos(name, house)]);
  return [...own, ...commons, ...beauty.map(bare)].slice(0, 12);
}

/* ---------- Wider search: perfumes Scento does not list ---------- */
const tidyName = (name: string, house: string) => {
  const brand = normalize(house).split(" ");
  const words = name.replace(/[|,()]/g, " ").split(/\s+/).filter(Boolean).filter((w) => { const n = normalize(w); return n && !brand.includes(n) && !/^\d*(ml|oz)$/.test(n); });
  return words.join(" ").replace(/\b(eau de (parfum|toilette|cologne)|edp|edt|perfume|spray|vaporisateur|fl oz)\b/gi, "").replace(/\s+\d+$/, "").replace(/\s+/g, " ").trim();
};
const blank = { audience: null, year: null, notes: { top: [], heart: [], base: [] }, source: null } as const;

async function searchBeauty(q: string): Promise<Fragrance[]> {
  const url = new URL("https://world.openbeautyfacts.org/cgi/search.pl");
  url.search = String(new URLSearchParams({ search_terms: normalize(q).replace(/\bn(?=\d)/g, "no "), search_simple: "1", action: "process", json: "1", page_size: "40", fields: "code,product_name,brands,image_front_url,categories_tags" }));
  const data = await getJson(url, Beauty, 7 * DAY);
  const need = normalize(q).split(" ").length;
  const out = new Map<string, Fragrance>();
  for (const p of data?.products ?? []) {
    const house = (p.brands ?? "").split(",")[0].trim(), label = p.product_name ?? "";
    const tags = (p.categories_tags ?? []).join(" ").toLowerCase();
    const isPerfume = /perfum|parfum|toilette|fragrance|cologne/.test(`${tags} ${normalize(label)}`);
    if (!house || !isPerfume || NOT_A_BOTTLE.test(normalize(label)) || /deodorant|shower|shampoo|lotion/.test(tags) || matched(q, `${label} ${house}`) < need) continue;
    const name = tidyName(label, house).slice(0, 120);
    const key = scentKey({ name, house });
    if (!name || (out.has(key) && out.get(key)!.photo)) continue;
    const src = p.image_front_url?.startsWith("https://") ? p.image_front_url : null;
    const href = `https://world.openbeautyfacts.org/product/${encodeURIComponent(p.code)}`;
    out.set(key, { ...blank, notes: { top: [], heart: [], base: [] }, id: `obf-${p.code}`.slice(0, 60), name, house: house.slice(0, 120), concentration: strength(label), audience: audienceOf(label), hint: reputation({ name, house }), photo: src ? { src, credit: "Open Beauty Facts, CC BY-SA", href } : null });
  }
  return [...out.values()].slice(0, 12);
}

const Named = z.union([z.string(), z.object({ name: z.string() })]).transform((n) => (typeof n === "string" ? n : n.name));
const FragellaFull = FragellaRow.extend({ _id: z.string().nullish(), Gender: z.string().nullish(), Year: z.union([z.string(), z.number()]).nullish(), OilType: z.string().nullish(), "General Notes": z.array(Named).nullish(), Notes: z.object({ Top: z.array(Named).nullish(), Middle: z.array(Named).nullish(), Base: z.array(Named).nullish() }).nullish() });

/** Richer than Open Beauty Facts (notes as well as photos), but needs a key. */
async function searchFragella(q: string): Promise<Fragrance[]> {
  const key = process.env.FRAGELLA_API_KEY;
  if (!key) return [];
  const url = new URL("https://api.fragella.com/api/v1/fragrances");
  url.search = String(new URLSearchParams({ search: q, limit: "10" }));
  const body = await getJson(url, z.union([z.array(FragellaFull), z.object({ data: z.array(FragellaFull) })]), DAY, { "x-api-key": key });
  const cut = (a?: string[] | null) => (a ?? []).slice(0, 30).map((s) => s.slice(0, 60));
  return (!body ? [] : Array.isArray(body) ? body : body.data).map((r) => {
    const src = r["Image URL Transparent"] || r["Image URL"];
    const tiers = { top: cut(r.Notes?.Top), heart: cut(r.Notes?.Middle), base: cut(r.Notes?.Base) };
    const g = r.Gender?.toLowerCase();
    return {
      id: `fragella-${r._id ?? scentKey({ name: r.Name, house: r.Brand })}`.slice(0, 200), name: r.Name.slice(0, 120), house: r.Brand.slice(0, 120),
      audience: g === "men" ? "m" : g === "women" ? "f" : g === "unisex" ? "u" : null, year: Number.parseInt(String(r.Year ?? "")) || null, concentration: strength(r.OilType),
      notes: tiers.top.length + tiers.heart.length + tiers.base.length ? tiers : { top: [], heart: cut(r["General Notes"]), base: [] },
      hint: reputation({ name: r.Name, house: r.Brand }), photo: src?.startsWith("https://") ? { src, credit: "Fragella", href: "https://fragella.com" } : null, source: { label: "Fragella", url: "https://fragella.com" },
    } satisfies Fragrance;
  });
}

/** Whole records, deduplicated. Asked for explicitly, never while typing: these sources limit requests. */
export async function searchWider(q: string): Promise<Fragrance[]> {
  const [a, b] = await Promise.all([searchFragella(q), searchBeauty(q)]);
  const seen = new Set<string>();
  return [...a, ...b].filter((f) => !seen.has(scentKey(f)) && seen.add(scentKey(f)));
}
