import { searchScento, searchWider } from "@/server/sources";
import { fail } from "@/server/http";

export async function GET(req: Request) {
  const p = new URL(req.url).searchParams;
  const q = (p.get("q") ?? "").trim().slice(0, 80);
  const cursor = p.get("cursor") ?? undefined;
  if (q.length < 2) return fail(400, "Type at least two letters.");
  if (cursor && !/^[\w+/=-]{1,200}$/.test(cursor)) return fail(400, "That page is not valid.");
  if (p.get("wider")) return Response.json({ fragrances: await searchWider(q) }, { headers: { "cache-control": "no-store" } });
  const r = await searchScento(q, cursor);
  if (!r) return fail(502, "The fragrance library is not answering. Try again in a moment.");
  return Response.json(r, { headers: { "cache-control": "public, s-maxage=86400, stale-while-revalidate=604800" } });
}
