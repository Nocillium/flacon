/**
 * The classifier. Pure functions, no network.
 *   notes -> accords (weighted by place in the pyramid) -> moods + seasons
 * Accords follow the Edwards fragrance wheel (fresh / floral / amber / woody), split finer
 * where the split changes when you would wear something.
 */
import type { Concentration, Notes } from "./types";

export const ACCORDS = {
  citrus: { label: "Citrus", color: "#e9c22e", family: "Fresh" },
  aquatic: { label: "Marine", color: "#4ba3c7", family: "Fresh" },
  green: { label: "Verdant", color: "#6f9e4c", family: "Fresh" },
  aromatic: { label: "Aromatic", color: "#7d8fc9", family: "Fresh" },
  fruity: { label: "Fruited", color: "#e0637a", family: "Floral" },
  floral: { label: "Floral", color: "#e59ab8", family: "Floral" },
  white: { label: "White floral", color: "#e8dcae", family: "Floral" },
  powdery: { label: "Powdered", color: "#b9a3cf", family: "Floral" },
  musk: { label: "Musk", color: "#c9bdb4", family: "Floral" },
  gourmand: { label: "Gourmand", color: "#b9713e", family: "Amber" },
  spice: { label: "Spiced", color: "#b8412b", family: "Amber" },
  amber: { label: "Amber", color: "#d08a24", family: "Amber" },
  boozy: { label: "Spirits & tobacco", color: "#7a4521", family: "Amber" },
  wood: { label: "Woods", color: "#86694f", family: "Woody" },
  smoke: { label: "Smoke & leather", color: "#4a3f42", family: "Woody" },
} as const;

export type Accord = keyof typeof ACCORDS;
export type AccordVector = Partial<Record<Accord, number>>;
const KEYS = Object.keys(ACCORDS) as Accord[];

export const MOODS = {
  daylight: { label: "Daylight", gloss: "Day", line: "Easy company from breakfast to late afternoon." },
  crisp: { label: "Crisp", gloss: "Fresh", line: "Citrus, sea air and cut greens." },
  polished: { label: "Polished", gloss: "Office", line: "Composed, close to the skin, never loud." },
  unhurried: { label: "Unhurried", gloss: "Casual", line: "For weekends and clothes you forget you are wearing." },
  vigor: { label: "Vigor", gloss: "Sport", line: "Holds up to heat and movement." },
  rendezvous: { label: "Rendezvous", gloss: "Date", line: "Warm, and best at close range." },
  afterdark: { label: "After Dark", gloss: "Night", line: "Rich enough to carry across a room." },
  blacktie: { label: "Black Tie", gloss: "Formal", line: "Structured and grown-up, for when you dress up." },
  fireside: { label: "Fireside", gloss: "Cozy", line: "Resin, spice and sugar for cold evenings." },
} as const;
export type Mood = keyof typeof MOODS;
export const MOOD_KEYS = Object.keys(MOODS) as Mood[];

export const SEASONS = ["Spring", "Summer", "Autumn", "Winter"] as const;
export type Season = (typeof SEASONS)[number];

/* ---------- note lexicon: first matching pattern wins, so specific before general ---------- */
const N = (pattern: string, v: AccordVector): [RegExp, AccordVector] => [new RegExp(`\\b(?:${pattern})\\b`), v];
const LEXICON: [RegExp, AccordVector][] = [
  N("lemon verbena|verbena|lemongrass|petitgrain", { citrus: 0.6, green: 0.4 }),
  N("orange blossom|neroli|orange flower", { white: 0.7, citrus: 0.3 }),
  N("bitter almond|almonds?", { gourmand: 0.8, powdery: 0.2 }),
  N("tobacco blossom|tobacco|hay", { boozy: 0.8, amber: 0.2 }),
  N("rum|whisk(?:e)?y|cognac|bourbon|brandy|liqueur|champagne|wine|absinthe|gin", { boozy: 0.9, gourmand: 0.1 }),
  N("vanilla orchid", { gourmand: 0.6, white: 0.4 }),
  N("black orchid|orchid", { white: 0.6, amber: 0.4 }),
  N("violet leaf|violet leaves|tomato leaf|fig leaf|fig tree|bulrush|bamboo|papyrus|galbanum|green notes?|green leaves|leaves|grass|ivy|aloe|cactus", { green: 1 }),
  N("figs?", { green: 0.5, fruity: 0.5 }),
  N("green tea|black tea|white tea|tea|mate|matcha", { green: 0.6, aromatic: 0.4 }),
  N("green apple", { fruity: 0.6, green: 0.4 }),
  N("green mango", { fruity: 0.5, green: 0.5 }),
  N("cucumber|melon|watermelon", { aquatic: 0.6, fruity: 0.4 }),
  N("water jasmine|lotus|water lily|blue lotus", { aquatic: 0.6, floral: 0.4 }),
  N("sea notes?|sea salt|salt|sea|marine(?: notes?)?|aquatic(?: notes?)?|water(?:y)?(?: notes?)?|ozonic(?: notes?)?|calone|seaweed|ocean|rain", { aquatic: 1 }),
  N("bergamot|lemon|lime|grapefruit|mandarin|tangerine|orange|yuzu|citron|citrus(?:es)?|clementine|kumquat|pomelo|cedrat", { citrus: 1 }),
  N("mint|spearmint|peppermint|lavender|lavandin|rosemary|thyme|clary sage|sage|basil|bay leaf|artemisia|wormwood|juniper(?: berries)?|cypress|eucalyptus|geranium|pelargonium|angelica|coriander|camphor|shiso", { aromatic: 1 }),
  N("pine(?: needles?)?|fir(?: balsam| resin)?|spruce", { green: 0.4, wood: 0.6 }),
  N("cherry|plum|dried fruits?|dates?|raisins?", { fruity: 0.6, gourmand: 0.4 }),
  N("coconut", { gourmand: 0.6, fruity: 0.4 }),
  N("pear|apple|quince|pineapple|peach|apricot|nectarine|mango|passion ?fruit|litchi|lychee|raspberry|strawberry|blackberry|blackcurrant|black currant|cassis|red berries|berries|currants?|pomegranate|persimmon|guava|papaya|banana|kiwi|grape|rhubarb|fruits?|fruity(?: notes?)?|tropical fruits?", { fruity: 1 }),
  N("iris|orris(?: root)?|heliotrope|powder(?:y)?(?: notes?)?|aldehydes?|aldehydic|rice|mimosa|talc|violet", { powdery: 1 }),
  N("tuberose|jasmine(?: sambac)?|gardenia|frangipani|tiare|ylang(?:[ -]ylang)?|lily|datura|rangoon creeper|honeysuckle|white flowers?|magnolia", { white: 1 }),
  N("lily of the valley|muguet|rose|peony|freesia|hyacinth|bluebell|osmanthus|hawthorn|olive blossom|ginger flower|cherry blossom|blossom|carnation|cyclamen|wisteria|lilac|narcissus|daffodil|flowers?|floral(?: notes?)?|may rose|hibiscus", { floral: 1 }),
  N("ambrette|white musk|musks?|musky(?: notes?)?|cashmeran|cotton|linen|soap|clean notes?|iso e super", { musk: 1 }),
  N("suede", { smoke: 0.5, musk: 0.3, powdery: 0.2 }),
  N("ambergris|ambrox(?:an|ide)?|amberwood|ambroxide|cashmere wood|akigalawood|white woods?", { wood: 0.5, amber: 0.2, musk: 0.3 }),
  N("tonka(?: beans?)?|vanilla|vanillin|benzoin|peru balsam|tolu balsam|balsam", { amber: 0.5, gourmand: 0.5 }),
  N("praline|caramel|toffee|chocolate|cocoa|cacao|coffee|honey|beeswax|sugar|brown sugar|cotton candy|whipped cream|cream|milk|marshmallow|hazelnut|pistachio|chestnut|nuts?|cake|cookie|biscuit|gourmand(?: notes?)?|maple|dulce de leche|licorice|liquorice", { gourmand: 1 }),
  N("pink pepper|black pepper|sichuan pepper|pepper|ginger|cardamom", { spice: 0.6, aromatic: 0.4 }),
  N("cinnamon|nutmeg|clove|saffron|cumin|caraway|anise|star anise|pimento|allspice|paprika|chil[il]i?|spices?|spicy(?: notes?)?|turmeric|mace", { spice: 1 }),
  N("incense|frankincense|olibanum|myrrh|opoponax|elemi", { amber: 0.5, smoke: 0.5 }),
  N("labdanum|amber|styrax|resins?|copal|oriental notes?", { amber: 1 }),
  N("oud|agarwood|leather|birch(?: tar)?|smoke|coal|tar|gunpowder|castoreum|cade|truffle|black truffle", { smoke: 0.8, wood: 0.2 }),
  N("oakmoss|moss|tree moss", { wood: 0.6, green: 0.4 }),
  N("patchouli", { wood: 0.75, amber: 0.25 }),
  N("vetiver|flint|mineral(?: notes?)?|cedar(?:wood)?|sandalwood|guaiac(?: ?wood)?|rosewood|mahogany|oak|sycamore|teak|ebony|cypriol|nagarmotha|hinoki|driftwood|woods?|woody(?: notes?)?", { wood: 1 }),
];
/** Longer phrases that a general pattern above would otherwise swallow. */
const EXACT: Record<string, AccordVector> = {
  "lily of the valley": { floral: 1 },
  "cotton candy": { gourmand: 1 },
  "cherry blossom": { floral: 1 },
  "black truffle": { smoke: 0.8, wood: 0.2 },
  "cashmere wood": { wood: 0.5, amber: 0.2, musk: 0.3 },
  "blood orange": { citrus: 0.8, fruity: 0.2 },
  "orange blossom": { white: 0.7, citrus: 0.3 },
  "ginger flower": { floral: 1 },
};

export const cleanNote = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z\s-]/g, " ").replace(/\s+/g, " ").trim();

export function noteAccords(note: string): AccordVector | null {
  const n = cleanNote(note);
  return EXACT[n] ?? LEXICON.find(([re]) => re.test(n))?.[1] ?? null;
}

/* Base notes last for hours and top notes for minutes, so the base says more about when to wear it. */
const TIER = { top: 0.85, heart: 1, base: 1.1 };

/* Some materials are noticed far beyond their count in a list (marine, citrus); woods mostly support. */
const POTENCY: AccordVector = { aquatic: 2, citrus: 1.5, aromatic: 1.4, green: 1.2, boozy: 1.4, smoke: 1.2, wood: 0.7, white: 0.9 };

export function accordsOf(notes: Notes): AccordVector {
  const v: AccordVector = {};
  let total = 0;
  for (const tier of ["top", "heart", "base"] as const) {
    for (const note of notes[tier]) {
      const hit = noteAccords(note);
      if (!hit) continue;
      for (const k of KEYS) {
        const add = (hit[k] ?? 0) * TIER[tier] * (POTENCY[k] ?? 1);
        if (add) { v[k] = (v[k] ?? 0) + add; total += add; }
      }
    }
  }
  for (const k of KEYS) if (v[k]) v[k] = v[k]! / total;
  return v;
}

const row = (citrus: number, aquatic: number, green: number, aromatic: number, fruity: number, floral: number, white: number, powdery: number, musk: number, gourmand: number, spice: number, amber: number, boozy: number, wood: number, smoke: number): Record<Accord, number> =>
  ({ citrus, aquatic, green, aromatic, fruity, floral, white, powdery, musk, gourmand, spice, amber, boozy, wood, smoke });

/*                       cit   aqua  grn   arom  fruit flor  white pwdr  musk  gour  spice amber booz  wood  smoke */
const MOOD_WEIGHTS: Record<Mood, Record<Accord, number>> = {
  daylight:   row( 0.9,  0.9,  0.8,  0.5,  0.5,  0.8,  0.2,  0.3,  0.4, -0.5, -0.3, -0.5, -0.8,  0.1, -0.7),
  crisp:      row( 1.0,  1.2,  1.0,  0.5,  0.2,  0.1, -0.2, -0.2,  0.1, -0.7, -0.4, -0.6, -0.9,  0.0, -0.7),
  polished:   row( 0.4,  0.2,  0.5,  0.6,  0.0,  0.4,  0.1,  0.7,  0.7, -0.6, -0.1, -0.3, -0.7,  0.5, -0.4),
  unhurried:  row( 0.4,  0.3,  0.4,  0.1,  0.8,  0.6,  0.1,  0.1,  0.8,  0.2, -0.3, -0.2, -0.5,  0.1, -0.6),
  vigor:      row( 0.9,  1.4,  0.5,  0.6,  0.0, -0.2, -0.5, -0.5,  0.1, -1.0, -0.5, -0.8, -1.2,  0.1, -0.8),
  rendezvous: row(-0.4, -0.6, -0.5, -0.1,  0.4,  0.3,  0.7,  0.3,  0.5,  1.0,  0.5,  0.8,  0.6,  0.1,  0.1),
  afterdark:  row(-0.5, -0.8, -0.7, -0.2,  0.1, -0.1,  0.5,  0.0,  0.1,  0.8,  0.8,  1.0,  1.0,  0.3,  0.9),
  blacktie:   row(-0.2, -0.6, -0.2,  0.1, -0.4,  0.2,  0.4,  0.8,  0.1, -0.1,  0.3,  0.5,  0.6,  0.6,  0.9),
  fireside:   row(-0.7, -1.0, -0.6, -0.2, -0.1, -0.5, -0.4, -0.1,  0.0,  1.0,  0.9,  0.8,  1.2,  0.2,  0.6),
};
const SEASON_WEIGHTS: Record<Season, Record<Accord, number>> = {
  Spring:     row( 0.5,  0.3,  0.8,  0.5,  0.5,  1.0,  0.5,  0.6,  0.5, -0.2, -0.2, -0.2, -0.6,  0.1, -0.4),
  Summer:     row( 1.0,  1.2,  0.7,  0.4,  0.5,  0.2,  0.2, -0.3,  0.2, -0.7, -0.5, -0.6, -1.0, -0.1, -0.8),
  Autumn:     row(-0.2, -0.6, -0.1,  0.2,  0.1,  0.0,  0.1,  0.3,  0.2,  0.5,  0.8,  0.6,  0.8,  0.7,  0.7),
  Winter:     row(-0.6, -1.0, -0.6, -0.2, -0.1, -0.2,  0.1,  0.2,  0.1,  0.9,  0.8,  1.0,  1.1,  0.4,  0.8),
};

const dot = (a: AccordVector, b: AccordVector) => KEYS.reduce((s, k) => s + (a[k] ?? 0) * (b[k] ?? 0), 0);
const isEmpty = (v: AccordVector) => !KEYS.some((k) => v[k]);

export function moodScores(v: AccordVector, concentration?: Concentration): Record<Mood, number> {
  const rich = concentration === "Parfum" ? 0.05 : concentration === "Cologne" ? -0.05 : 0;
  return Object.fromEntries(
    MOOD_KEYS.map((m) => {
      const lean = ["afterdark", "blacktie", "rendezvous", "fireside"].includes(m) ? rich : -rich;
      return [m, dot(v, MOOD_WEIGHTS[m]) + lean];
    }),
  ) as Record<Mood, number>;
}

export function classify(notes: Notes, concentration?: Concentration) {
  const accords = accordsOf(notes);
  if (isEmpty(accords)) return { accords, moods: [] as Mood[], seasons: [] as Season[] };
  const scores = moodScores(accords, concentration);
  const ranked = [...MOOD_KEYS].sort((a, b) => scores[b] - scores[a]);
  const best = scores[ranked[0]];
  // Keep moods that are strong outright and near the leader; always keep the leader.
  const moods = ranked.filter((m, i) => i === 0 || (i < 4 && scores[m] >= 0.22 && scores[m] >= best * 0.6));
  const s = SEASONS.map((name) => ({ name, score: dot(accords, SEASON_WEIGHTS[name]) }));
  const top = Math.max(...s.map((x) => x.score));
  const seasons = s.filter((x) => x.score >= Math.max(0.1, top * 0.6) || x.score === top).map((x) => x.name);
  return { accords, moods, seasons };
}

export function similarity(a: AccordVector, b: AccordVector): number {
  const d = Math.sqrt(dot(a, a) * dot(b, b));
  return d ? dot(a, b) / d : 0;
}

export function topAccords(v: AccordVector, n = 4): { key: Accord; share: number }[] {
  return KEYS.filter((k) => v[k]).map((key) => ({ key, share: v[key]! })).sort((a, b) => b.share - a.share).slice(0, n);
}

/** The user's own filing wins, then a source hint, then the classifier. */
export function moodsOf(f: { notes: Notes; concentration: Concentration | null; hint: Mood[] | null; moods?: Mood[] | null }): Mood[] {
  return f.moods ?? f.hint ?? classify(f.notes, f.concentration ?? undefined).moods;
}

/** Everything the classifier knows, for the Android app, which reads it from a generated file (tests/app-tables.test.ts). */
export const TABLES = {
  accords: ACCORDS, moods: MOODS, seasons: SEASONS, tier: TIER, potency: POTENCY, moodWeights: MOOD_WEIGHTS, seasonWeights: SEASON_WEIGHTS, exact: EXACT,
  lexicon: LEXICON.map(([re, v]) => [re.source, v] as const),
};
