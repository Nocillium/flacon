import { fetchScento, findPhoto, findPhotos } from "@/server/sources";
import { fail, ok } from "@/server/http";

/** ?ref= gives a full record with its page photo; other photo sources are tried by name once a scent is added. ?name=&house= looks for a photo only; &choices=1 gives several to pick from. */
export async function GET(req: Request) {
  const p = new URL(req.url).searchParams;
  const ref = p.get("ref");
  if (ref !== null) {
    if (!/^[a-z0-9-]{1,150}$/i.test(ref)) return fail(400, "That reference is not valid.");
    const f = await fetchScento(ref);
    if (!f) return fail(502, "We could not load that fragrance. Try again, or enter it by hand.");
    return ok({ fragrance: f });
  }
  const name = (p.get("name") ?? "").slice(0, 120);
  if (!name) return fail(400, "A name is needed.");
  if (p.get("choices")) return ok({ photos: await findPhotos(name, (p.get("house") ?? "").slice(0, 120)) });
  return ok({ photo: await findPhoto(name, (p.get("house") ?? "").slice(0, 120)) });
}
