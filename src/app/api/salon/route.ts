import { Action } from "@/lib/salon";
import { getAuth } from "@/server/auth";
import { getPool } from "@/server/db";
import { fail, ok, readJson, sameOrigin } from "@/server/http";
import { Refuse, Salon, isAdmin } from "@/server/salon";

export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail(403, "Request blocked.");
  const auth = await getAuth();
  const s = auth && (await auth.api.getSession({ headers: req.headers }));
  if (!s) return fail(401, "Sign in to use Collections and Events.");
  if (req.headers.get("x-flacon-user") !== s.user.id) return fail(409, "A different account is signed in now. Reload the page.");
  const a = Action.safeParse(await readJson(req));
  if (!a.success) return fail(400, "That request is not valid.");
  const pool = getPool()!;
  const admin = isAdmin(s.user, process.env.FLACON_ADMINS);
  try {
    return ok(await new Salon(async (t, p) => (await pool.query(t, p)).rows, s.user.id, admin).run(a.data));
  } catch (e) {
    if (e instanceof Refuse) return fail(e.status, e.message);
    console.error("[salon]", a.data.do, e instanceof Error ? e.message : e);
    return fail(500, "Something went wrong. Try again.");
  }
}
