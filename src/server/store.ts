import "server-only";
import { merge } from "@/lib/merge";
import { EMPTY, type Cabinet } from "@/lib/types";
import { getPool, prepare, type Query } from "./db";

/** One cabinet per account. Every query is bound to the signed-in user's id. */
export class Store {
  constructor(private q: Query) {}

  /** Merge with what is stored. Compare-and-swap on version, so two devices cannot overwrite each other. null: no such account. */
  async sync(userId: string, incoming: Omit<Cabinet, "worn"> & { worn?: Cabinet["worn"] }): Promise<Cabinet | null> {
    for (let attempt = 0; attempt < 8; attempt++) {
      const [row] = await this.q("select data, version from flacon_cabinets where user_id = $1", [userId]);
      if (!row) {
        // Selecting from the user table means a deleted account cannot be written back into being.
        const first = merge(EMPTY, incoming);
        const made = await this.q("insert into flacon_cabinets (user_id, data) select id, $2::jsonb from flacon_user where id = $1 on conflict do nothing returning 1 as ok", [userId, JSON.stringify(first)]);
        if (made.length) return first;
        if (!(await this.q("select 1 as ok from flacon_user where id = $1", [userId])).length) return null;
        continue;
      }
      const merged = merge(row.data as Cabinet, incoming);
      const done = await this.q(
        "update flacon_cabinets set data = $2::jsonb, version = version + 1, updated_at = now() where user_id = $1 and version = $3 returning version",
        [userId, JSON.stringify(merged), row.version],
      );
      if (done.length) return merged;
    }
    throw new Error("sync contention");
  }
}

export async function getStore(): Promise<Store | null> {
  const pool = getPool();
  if (!pool) return null;
  await prepare();
  return new Store(async (text, params) => (await pool.query(text, params)).rows);
}
