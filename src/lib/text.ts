export const normalize = (s: string) =>
  s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/°/g, "").replace(/['’]/g, "").replace(/[^a-z0-9]+/g, " ").trim().replace(/\b(?:no|n) (?=\d)/g, "n");

/** One key per scent whatever source it came from. */
export const scentKey = (f: { name: string; house: string }) => normalize(`${f.house} ${f.name}`);

/** Edit distance, for forgiving misspelled searches. */
export function distance(a: string, b: string): number {
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length];
}

/** How many query words the text answers, allowing a typo in longer words. */
export function matched(query: string, text: string): number {
  const have = normalize(text).split(" ");
  return normalize(query).split(" ").filter((w) => have.some((h) => h.startsWith(w) || (w.length > 4 && distance(w, h) <= (w.length > 6 ? 2 : 1)))).length;
}
