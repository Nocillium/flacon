import { CabinetSchema } from "@/lib/types";
import { getStore } from "@/server/store";
import { fail, ok, readJson, readKey, sameOrigin } from "@/server/http";

export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail(403, "Request blocked.");
  const store = getStore();
  const key = await readKey();
  if (!store || !key) return fail(401, "This device is not linked to a backup.");
  const parsed = CabinetSchema.safeParse(await readJson(req));
  if (!parsed.success) return fail(400, "The cabinet could not be read, or is too large to back up.");
  const merged = await store.sync(key, parsed.data);
  return merged ? ok(merged) : fail(401, "That backup no longer exists.");
}
