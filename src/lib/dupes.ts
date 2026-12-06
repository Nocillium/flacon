import { normalize } from "./text";

type Named = { name: string; house: string };
/**
 * Pairs the fragrance community widely agrees on, original first. No open source publishes these reliably: shared notes
 * alone give wrong answers, and retailer lists call ordinary designer scents dupes. Leave a pair out when in doubt;
 * a person can always write their own on a bottle. A name after ~ is another name for a dupe already in the list.
 */
const PAIRS: [original: string, dupes: string][] = [
  ["Creed|Aventus", "Armaf|Club de Nuit Intense Man; Armaf|Club de Nuit Intense Man Limited Edition Parfum; Al Haramain|L'Aventure; Afnan|Supremacy Silver; Maison Alhambra|La Vie Est Adventure"],
  ["Creed|Silver Mountain Water", "Armaf|Club de Nuit Sillage"],
  ["Creed|Millésime Impérial", "Armaf|Club de Nuit Milestone"],
  ["Creed|Aventus for Her", "Al Haramain|L'Aventure Femme"],
  ["Creed|Green Irish Tweed", "Dossier|Green Verbena"],
  ["Chanel|Coco Mademoiselle", "Armaf|Club de Nuit Woman; ~Armaf|Club de Nuit"],
  ["Chanel|Bleu de Chanel", "Armaf|Club de Nuit Blue Iconic; Armaf|Club de Nuit Iconic"],
  ["Dior|Sauvage", "Armaf|Ventana; Maison Alhambra|Salvo; Fragrance World|Suave; Afnan|Modest Une Pour Homme; Armaf|Hunter Intense"],
  ["Dior|Sauvage Elixir", "Lattafa|Asad; Maison Alhambra|Salvo Elixir"],
  ["Dior|Dior Homme Intense", "Lattafa|His Confession; Fragrance World|Parfum D'Hommes Intense; Maison Alhambra|Dark Door Intense"],
  ["Dior|Gris Dior", "Maison Alhambra|Grise"],
  ["Jean Paul Gaultier|Ultra Male", "Afnan|9 PM"],
  ["Giorgio Armani|My Way", "Afnan|9 AM Pour Femme"],
  ["Giorgio Armani|Acqua di Giò Profumo", "Maison Alhambra|Jorge Di Profumo"],
  ["Rabanne|Invictus Aqua", "~Rasasi|Hawas; Rasasi|Hawas for Him"],
  ["Yves Saint Laurent|Y Eau de Parfum", "Lattafa|Fakhar Black; ~Lattafa|Fakhar; ~Lattafa|Fakhar for Men; ~Maison Alhambra|Yeah; Maison Alhambra|Yeah! Man"],
  ["Yves Saint Laurent|Libre", "Maison Alhambra|Libbra; Maison Alhambra|Léonie"],
  ["Yves Saint Laurent|Black Opium", "Dossier|Ambery Vanilla; La Rive|Touch of Woman"],
  ["Versace|Eros", "Maison Alhambra|Versencia Oro; Dossier|Ambery Mint"],
  ["Viktor&Rolf|Flowerbomb", "Maison Alhambra|Victoria Flower"],
  ["Carolina Herrera|Good Girl", "Al Haramain|Rawaa; Lattafa|Qimmah for Women"],
  ["Burberry|Goddess", "Maison Alhambra|Athena"],
  ["Narciso Rodriguez|For Her", "Maison Alhambra|Narissa For Her"],
  ["By Kilian|Angels' Share", "Lattafa|Khamrah; Maison Alhambra|Kismet Magic"],
  ["Initio|Oud for Greatness", "Lattafa|Bade'e Al Oud Oud for Glory; ~Lattafa|Oud for Glory"],
  ["Initio|Side Effect", "French Avenue|After Effect; Fragrance World|Intro Aftermath; Maison Alhambra|Infini Elixir"],
  ["Kayali|Vanilla 28", "Paris Corner|Eshal Vanilla"],
  ["Le Labo|Santal 33", "Dossier|Woody Sandalwood"],
  ["Louis Vuitton|Imagination", "French Avenue|Essence de Blanc"],
  ["Louis Vuitton|L'Immensité", "Maison Alhambra|Jean Lowe Immortal"],
  ["Louis Vuitton|Ombre Nomade", "Maison Alhambra|Jean Lowe Ombre; ~Maison Alhambra|Jean Lowe Noir; Lattafa|Al Qiam Gold"],
  ["Maison Francis Kurkdjian|Baccarat Rouge 540", "Maison Alhambra|Baroque Rouge 540; Lattafa|Ana Abiyedh Rouge; Al Haramain|Amber Oud Rouge Edition; ~Al Haramain|Amber Oud Rouge; Orientica|Amber Rouge; Fragrance World|Barakkat Rouge 540; Armaf|Club de Nuit Untold; Dossier|Ambery Saffron; Zara|Red Temptation"],
  ["Maison Francis Kurkdjian|Grand Soir", "Lattafa|Eternal Oud; Fragrance World|Soir"],
  ["Maison Francis Kurkdjian|Gentle Fluidity Gold", "Fragrance World|Barakkat Gentle Gold; Orientica|Velvet Gold"],
  ["Maison Francis Kurkdjian|Gentle Fluidity Silver", "Fragrance World|Varakh Silver"],
  ["Maison Francis Kurkdjian|Oud Satin Mood", "Paris Corner|Oud Satin"],
  ["Maison Margiela|By the Fireplace", "Dossier|Woody Chestnut; Fragrance World|Olfactory Bonfire; Paris Corner|Emir Camp Fire"],
  ["Parfums de Marly|Althaïr", "French Avenue|Liquid Brun"],
  ["Parfums de Marly|Delina", "~Maison Alhambra|Delilah; Maison Alhambra|Delilah Pour Femme; French Avenue|An Equestrian Series Della"],
  ["Parfums de Marly|Sedley", "Lattafa|Maahir Legacy"],
  ["Parfums de Marly|Layton", "Al Haramain|Détour Noir"],
  ["Tom Ford|Bitter Peach", "Maison Alhambra|Coral Blush; MonKoku|Peachy Vibes"],
  ["Tom Ford|Black Orchid", "Maison Alhambra|Black Origami; Dossier|Spicy Orchid"],
  ["Tom Ford|Lost Cherry", "Maison Alhambra|Lovely Chérie; Dossier|Ambery Cherry"],
  ["Tom Ford|Neroli Portofino", "Maison Alhambra|Porto Neroli"],
  ["Tom Ford|Ombré Leather", "Maison Alhambra|Opulence Leather; ~Maison Alhambra|Amber & Leather; Fragrance World|Cuir Leather"],
  ["Tom Ford|Oud Wood", "~Maison Alhambra|Woody Oud; Maison Alhambra|Dark Aoud; Lattafa|Oud Mood"],
  ["Tom Ford|Tobacco Vanille", "~Maison Alhambra|Tobacco Touch; Maison Alhambra|Eternal Touch; Al Haramain|Amber Oud Tobacco Edition"],
  ["Tom Ford|Vanilla Sex", "Maison Alhambra|Sensual Vanilla"],
  ["Xerjoff|Erba Pura", "Al Haramain|Amber Oud Gold Edition; Maison Alhambra|Philos Pura"],
  ["Xerjoff|Naxos", "Maison Alhambra|The Aurum Luxura; French Avenue|Fierte Luna; Paris Corner|Voux Elegante"],
  ["Ex Nihilo|Blue Talisman", "Afnan|Turathi Electric; Lattafa|Pride Art of Universe"],
];

/** Names one house goes by, so "YSL" and "Yves Saint Laurent" meet. */
const SAME_HOUSE: [RegExp, string][] = [
  [/^(ysl|yves saint laurent)\b/, "ysl"], [/^(mfk|maison francis kurkdjian)\b/, "mfk"], [/^(jpg|jean paul gaultier)\b/, "jpg"], [/^(by )?kilian\b/, "kilian"],
  [/^(paco )?rabanne\b/, "rabanne"], [/^(giorgio )?armani\b/, "armani"], [/^(christian )?dior\b/, "dior"], [/^(fragrance world|french avenue)\b/, "fragrance world"],
  [/^lattafa\b/, "lattafa"], [/^initio\b/, "initio"], [/^(paris corner|emir|pendora)\b/, "paris corner"], [/^al haramain\b/, "al haramain"],
];
const tag = (house: string) => {
  const h = normalize(house);
  return SAME_HOUSE.find(([r]) => r.test(h))?.[1] ?? h.replace(/ (perfumes?|parfums?|fragrances?)\b/g, "").trim();
};
/** "9 PM", "9pm" and "9pm Eau de Parfum" are one scent; "Sauvage" and "Sauvage Elixir" are not. */
const key = ({ name, house }: Named) => {
  let n = normalize(name).replace(/\b(eau de (parfum|toilette|cologne)|extrait de parfum|edp|edt)\b/g, " ").replace(/\s+/g, " ").trim();
  for (const h of [normalize(house), tag(house)]) {
    if (!h) continue;
    if (n.startsWith(`${h} `)) n = n.slice(h.length + 1);
    if (n.endsWith(` by ${h}`)) n = n.slice(0, -h.length - 4);
  }
  return `${tag(house)}|${n.replaceAll(" ", "")}`;
};
const parse = (s: string): Named => { const [house, name] = s.split("|"); return { house: house.trim(), name: name.trim() }; };
/** House first, as people say it: "Creed Aventus". Never "Dior Dior Homme" or "Dior Gris Dior". */
const spoken = ({ name, house }: Named) => (normalize(name).split(" ").includes(normalize(house)) ? name : `${house.replace(/^By /, "")} ${name}`);

export const PAIRED = PAIRS.flatMap(([o, list]) => list.split(";").map((d) => ({ original: parse(o), dupe: parse(d.replace("~", "")), alias: d.includes("~") })));
const originalOf = new Map(PAIRED.map(({ original, dupe }) => [key(dupe), spoken(original)]));
const dupesOf = new Map<string, string[]>();
for (const { original, dupe, alias } of PAIRED) if (!alias) dupesOf.set(key(original), [...(dupesOf.get(key(original)) ?? []), spoken(dupe)]);

/** What the reference says, whatever the person has written. */
export const knownOriginal = (f: Named): string | null => originalOf.get(key(f)) ?? null;
/** The person's own answer comes first. An empty one means they said it is not a dupe. */
export const dupeOf = (f: Named & { dupeOf?: string }): string | null => (f.dupeOf === undefined ? knownOriginal(f) : f.dupeOf || null);
export const knownDupes = (f: Named): string[] => dupesOf.get(key(f)) ?? [];

/** For the Android app (tests/app-tables.test.ts). */
export const DUPE_TABLES = { pairs: PAIRS, sameHouse: SAME_HOUSE.map(([re, tag]) => [re.source, tag] as const) };
