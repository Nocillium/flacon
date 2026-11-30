import { getAuth } from "@/server/auth";
import { fail } from "@/server/http";

async function handle(req: Request) {
  const auth = await getAuth();
  return auth ? auth.handler(req) : fail(503, "Sign-in is not set up on this site.");
}
export { handle as GET, handle as POST };
