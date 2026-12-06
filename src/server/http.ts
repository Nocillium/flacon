import "server-only";

export const fail = (status: number, error: string) => Response.json({ error }, { status, headers: { "cache-control": "no-store" } });
export const ok = (data: unknown) => Response.json(data, { headers: { "cache-control": "no-store" } });

/**
 * Writes must come from our own pages, or from the app. Backs up SameSite=Lax. Browsers always send Origin with a
 * POST, and another site cannot add a custom header without our permission, so "no Origin plus the app's header"
 * can only be a program acting for itself, never a page riding someone's cookies.
 */
export function sameOrigin(req: Request) {
  const origin = req.headers.get("origin");
  if (!origin) return req.headers.get("x-flacon-app") === "1" && !req.headers.has("cookie");
  try { return new URL(origin).host === req.headers.get("host"); } catch { return false; }
}

const MAX_BODY = 4_000_000; // Vercel rejects bodies over 4.5 MB
export async function readJson(req: Request): Promise<unknown> {
  if (Number(req.headers.get("content-length") ?? 0) > MAX_BODY) return undefined;
  const text = await req.text();
  if (text.length > MAX_BODY) return undefined;
  try { return JSON.parse(text); } catch { return undefined; }
}
