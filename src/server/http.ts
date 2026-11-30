import "server-only";

export const fail = (status: number, error: string) => Response.json({ error }, { status, headers: { "cache-control": "no-store" } });
export const ok = (data: unknown) => Response.json(data, { headers: { "cache-control": "no-store" } });

/** Writes must come from our own pages. Backs up SameSite=Lax. */
export function sameOrigin(req: Request) {
  const origin = req.headers.get("origin");
  try { return !!origin && new URL(origin).host === req.headers.get("host"); } catch { return false; }
}

const MAX_BODY = 4_000_000; // Vercel rejects bodies over 4.5 MB
export async function readJson(req: Request): Promise<unknown> {
  if (Number(req.headers.get("content-length") ?? 0) > MAX_BODY) return undefined;
  const text = await req.text();
  if (text.length > MAX_BODY) return undefined;
  try { return JSON.parse(text); } catch { return undefined; }
}
