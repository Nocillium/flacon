import { getAuth, onMainSite } from "@/server/auth";
import { ok } from "@/server/http";

export async function GET(req: Request) {
  const auth = onMainSite(req) ? await getAuth() : null;
  const s = auth && (await auth.api.getSession({ headers: req.headers }));
  return ok({ available: auth !== null, user: s ? { id: s.user.id, name: s.user.name, email: s.user.email } : null });
}
