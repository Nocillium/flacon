import { cookies } from "next/headers";
import { getStore, isKey, newKey } from "@/server/store";
import { COOKIE, fail, ok, readJson, readKey, sameOrigin, writeKey } from "@/server/http";

export async function GET() {
  return ok({ available: getStore() !== null, linked: (await readKey()) !== null });
}

/** Start a backup. The key is shown this once and only its hash is stored. */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail(403, "Request blocked.");
  const store = getStore();
  if (!store) return fail(503, "Backup is not set up on this site.");
  const key = newKey();
  await store.create(key);
  await writeKey(key);
  return ok({ key });
}

/** Open an existing backup on this device. */
export async function PUT(req: Request) {
  if (!sameOrigin(req)) return fail(403, "Request blocked.");
  const store = getStore();
  if (!store) return fail(503, "Backup is not set up on this site.");
  const key = (await readJson(req) as { key?: unknown } | undefined)?.key;
  const clean = typeof key === "string" ? key.replace(/[\s-]/g, "").toLowerCase() : key;
  if (!isKey(clean) || !(await store.exists(clean))) return fail(404, "No cabinet matches that key. Check for missing characters.");
  await writeKey(clean);
  return ok({ linked: true });
}

/** Unlink this device. The backup itself stays. */
export async function DELETE(req: Request) {
  if (!sameOrigin(req)) return fail(403, "Request blocked.");
  (await cookies()).delete(COOKIE);
  return ok({ linked: false });
}
