import { serializeSignedCookie } from "better-call";
import { z } from "zod";
import { B64URL, verifies } from "@/server/app-signin";
import { getAuth, onMainSite } from "@/server/auth";
import { getPool } from "@/server/db";
import { fail, ok, readJson, sameOrigin } from "@/server/http";

const Body = z.object({ code: z.string().regex(B64URL), verifier: z.string().regex(B64URL) });

/** The app trades its one-time code, with the secret only it holds, for a session of its own. */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail(403, "Request blocked.");
  const auth = onMainSite(req) ? await getAuth() : null;
  if (!auth) return fail(503, "Sign-in is not available here.");
  const b = Body.safeParse(await readJson(req));
  if (!b.success) return fail(400, "That request is not valid.");
  const [row] = (await getPool()!.query("delete from flacon_app_codes where code = $1 and expires_at > now() returning user_id, challenge", [b.data.code])).rows;
  if (!row || !verifies(b.data.verifier, row.challenge)) return fail(401, "Sign-in expired. Try again.");
  const ctx = await auth.$context;
  const user = await ctx.internalAdapter.findUserById(row.user_id);
  const session = user && (await ctx.internalAdapter.createSession(user.id));
  if (!user || !session) return fail(401, "That account no longer exists.");
  const token = (await serializeSignedCookie("", session.token, ctx.secret)).replace(/^=/, "");
  return ok({ token: decodeURIComponent(token), user: { id: user.id, name: user.name, email: user.email } });
}
