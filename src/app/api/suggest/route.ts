import { z } from "zod";
import { ACCORDS, MOODS } from "@/lib/scent";
import { AudienceSchema } from "@/lib/types";
import { suggestLive } from "@/server/sources";
import { fail, ok, readJson, sameOrigin } from "@/server/http";

const keys = <T extends object>(o: T) => z.enum(Object.keys(o) as [Extract<keyof T, string>, ...Extract<keyof T, string>[]]);
const AskSchema = z.object({
  audience: AudienceSchema,
  anchors: z.array(z.object({ name: z.string().max(120), house: z.string().max(120) })).max(3),
  loves: z.array(keys(ACCORDS)).max(3),
  gaps: z.array(keys(MOODS)).max(3),
});

/** POST so that what someone owns never lands in a URL or an access log. */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail(403, "That request came from another site.");
  const ask = AskSchema.safeParse(await readJson(req));
  if (!ask.success) return fail(400, "That request is not valid.");
  return ok(await suggestLive(ask.data));
}
