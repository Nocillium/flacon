import { B64URL, back, challengeCookie } from "@/server/app-signin";
import { getAuth, onMainSite, siteUrl } from "@/server/auth";

/** The app opens this in the phone's browser. It remembers the app's challenge, then hands over to Google. */
export async function GET(req: Request) {
  const challenge = new URL(req.url).searchParams.get("challenge") ?? "";
  const auth = onMainSite(req) ? await getAuth() : null;
  if (!auth) return back({ error: "unavailable" });
  if (!B64URL.test(challenge)) return back({ error: "failed" });
  const res = await auth.api.signInSocial({ body: { provider: "google", callbackURL: "/api/app/handoff", errorCallbackURL: "/api/app/handoff?error=1" }, headers: req.headers, asResponse: true });
  const { url } = (await res.json()) as { url?: string };
  if (!res.ok || !url) return back({ error: "failed" });
  const h = new Headers({ location: url, "cache-control": "no-store" });
  for (const c of res.headers.getSetCookie()) h.append("set-cookie", c);
  h.append("set-cookie", challengeCookie(challenge, siteUrl().startsWith("https:"), 600));
  return new Response(null, { status: 302, headers: h });
}
