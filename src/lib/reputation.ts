import type { Mood } from "./scent";
import { scentKey } from "./text";

/** Where a scent's established reputation goes beyond what its note list suggests. Keyed "house|name". */
const REPUTATION: Record<string, Mood[]> = {
  "Dior|Sauvage": ["crisp", "daylight", "polished", "afterdark"],
  "Dior|Fahrenheit": ["polished", "blacktie", "afterdark"],
  "Dior|Dior Homme Intense": ["blacktie", "rendezvous", "afterdark"],
  "Chanel|Bleu de Chanel": ["polished", "daylight", "rendezvous", "blacktie"],
  "Versace|Eros": ["afterdark", "rendezvous"],
  "Rabanne|1 Million": ["afterdark", "rendezvous"],
  "Rabanne|Phantom": ["afterdark", "unhurried"],
  "Rabanne|Olympéa": ["rendezvous", "afterdark"],
  "Yves Saint Laurent|La Nuit de L'Homme": ["rendezvous", "afterdark", "polished"],
  "Yves Saint Laurent|Libre": ["rendezvous", "polished", "afterdark"],
  "Hugo Boss|Boss Bottled": ["polished", "unhurried", "daylight"],
  "Creed|Aventus": ["daylight", "polished", "rendezvous"],
  "Armaf|Club de Nuit Intense Man": ["daylight", "polished", "afterdark"],
  "Chanel|Coco Mademoiselle": ["polished", "rendezvous", "daylight"],
  "Davidoff|Cool Water": ["crisp", "daylight", "vigor", "unhurried"],
  "Parfums de Marly|Layton": ["rendezvous", "afterdark", "polished"],
  "Dolce & Gabbana|The One for Men": ["rendezvous", "afterdark", "blacktie"],
  "Burberry|Her": ["unhurried", "daylight", "rendezvous"],
  "Ariana Grande|Cloud": ["unhurried", "rendezvous"],
};

const byKey = new Map(Object.entries(REPUTATION).map(([k, v]) => { const [house, name] = k.split("|"); return [scentKey({ house, name }), v]; }));
export const reputation = (f: { name: string; house: string }) => byKey.get(scentKey(f)) ?? null;
