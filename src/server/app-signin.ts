import "server-only";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

/** Where the browser sends people back to the app. Only the app that started sign-in holds the verifier, so a code caught by another app is useless. */
export const APP_RETURN = "flacon://signin";
export const CHALLENGE_COOKIE = "flacon_app_challenge";
export const B64URL = /^[A-Za-z0-9_-]{43,128}$/;

export const newCode = () => randomBytes(32).toString("base64url");
export function verifies(verifier: string, challenge: string) {
  const a = createHash("sha256").update(verifier).digest(), b = Buffer.from(challenge, "base64url");
  return a.length === b.length && timingSafeEqual(a, b);
}
export const back = (q: Record<string, string>, cookies: string[] = []) => {
  const h = new Headers({ location: `${APP_RETURN}?${new URLSearchParams(q)}`, "cache-control": "no-store" });
  for (const c of cookies) h.append("set-cookie", c);
  return new Response(null, { status: 302, headers: h });
};
export const challengeCookie = (value: string, secure: boolean, maxAge: number) =>
  `${CHALLENGE_COOKIE}=${value}; Path=/api/app; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure ? "; Secure" : ""}`;
