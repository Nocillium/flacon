import { CHALLENGE_COOKIE, B64URL, back, challengeCookie, newCode } from "@/server/app-signin";
import { getAuth, onMainSite, siteUrl } from "@/server/auth";
import { getPool } from "@/server/db";

/** Google has signed the person in, in the browser. Give the app a one-time code and sign the browser back out. */
export async function GET(req: Request) {
  const secure = siteUrl().startsWith("https:");
  const clear = challengeCookie("", secure, 0);
  const auth = onMainSite(req) ? await getAuth() : null;
  if (!auth || new URL(req.url).searchParams.has("error")) return back({ error: "failed" }, [clear]);
  const challenge = req.headers.get("cookie")?.split(/;\s*/).find((c) => c.startsWith(`${CHALLENGE_COOKIE}=`))?.slice(CHALLENGE_COOKIE.length + 1) ?? "";
  const s = await auth.api.getSession({ headers: req.headers });
  if (!s || !B64URL.test(challenge)) return back({ error: "failed" }, [clear]);
  const code = newCode();
  await getPool()!.query("delete from flacon_app_codes where expires_at < now()", []);
  await getPool()!.query("insert into flacon_app_codes (code, user_id, challenge, expires_at) values ($1, $2, $3, now() + interval '3 minutes')", [code, s.user.id, challenge]);
  // The app gets a session of its own; the browser's one is not needed.
  const out = await auth.api.signOut({ headers: req.headers, asResponse: true });
  return back({ code }, [clear, ...out.headers.getSetCookie()]);
}
