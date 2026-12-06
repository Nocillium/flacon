import "server-only";
import { betterAuth } from "better-auth";
import { bearer } from "better-auth/plugins";
import { getPool, prepare } from "./db";

export const siteUrl = () =>
  process.env.BETTER_AUTH_URL ?? (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000");

const DAY = 86_400;
function build() {
  const pool = getPool();
  const { GOOGLE_CLIENT_ID: clientId, GOOGLE_CLIENT_SECRET: clientSecret, BETTER_AUTH_SECRET: secret } = process.env;
  if (!pool || !clientId || !clientSecret) return null;
  if (!secret || secret.length < 32) {
    console.error("[auth] BETTER_AUTH_SECRET is missing or shorter than 32 characters, so sign-in is off.");
    return null;
  }
  return betterAuth({
    appName: "Flacon", baseURL: siteUrl(), secret, database: pool,
    telemetry: { enabled: false },
    // The Android app sends its own session as "Authorization: Bearer", signed so a bare token from elsewhere is refused.
    plugins: [bearer({ requireSignature: true })],
    socialProviders: {
      google: { clientId, clientSecret, prompt: "select_account", includeGrantedScopes: false },
    },
    user: { modelName: "flacon_user", deleteUser: { enabled: true } },
    session: { modelName: "flacon_session", expiresIn: 60 * DAY, updateAge: DAY, freshAge: 0 },
    account: { modelName: "flacon_account", accountLinking: { disableImplicitLinking: true }, updateAccountOnSignIn: false },
    verification: { modelName: "flacon_verification" },
    onAPIError: { errorURL: "/?signin=failed" },
    // Keep only what signing in needs: no Google tokens, picture, address or browser details.
    databaseHooks: {
      user: { create: { before: async (user) => ({ data: { ...user, image: null } }) } },
      account: { create: { before: async (a) => ({ data: { ...a, accessToken: null, refreshToken: null, idToken: null, accessTokenExpiresAt: null, refreshTokenExpiresAt: null } }) } },
      session: { create: { before: async (s) => ({ data: { ...s, ipAddress: null, userAgent: null } }) } },
    },
  });
}
let auth: ReturnType<typeof build> | undefined;

/** null when sign-in is not configured: the app then works without accounts. */
export async function getAuth() {
  if (auth === undefined) auth = build();
  if (auth) await prepare();
  return auth;
}

/** Google returns people to one address only, so other addresses (previews) do not offer sign-in. */
export const onMainSite = (req: Request) => req.headers.get("host") === new URL(siteUrl()).host;
