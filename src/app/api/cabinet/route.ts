import { CabinetSchema } from "@/lib/types";
import { getAuth } from "@/server/auth";
import { fail, ok, readJson, sameOrigin } from "@/server/http";
import { getStore } from "@/server/store";

export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail(403, "Request blocked.");
  const auth = await getAuth();
  const session = auth && (await auth.api.getSession({ headers: req.headers }));
  if (!session) return fail(401, "Sign in to save across devices.");
  // The page says whose list it is sending. If another tab has since switched accounts, the two must never mix.
  if (req.headers.get("x-flacon-user") !== session.user.id) return fail(409, "A different account is signed in now.");
  const parsed = CabinetSchema.safeParse(await readJson(req));
  if (!parsed.success) return fail(400, "The list could not be read, or is too large to save.");
  const merged = await (await getStore())!.sync(session.user.id, parsed.data);
  return merged ? ok(merged) : fail(401, "That account no longer exists.");
}
