import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { neon } from "@neondatabase/serverless";
import { merge } from "@/lib/merge";
import { EMPTY, type Cabinet } from "@/lib/types";

export type Query = (text: string, params: unknown[]) => Promise<Record<string, unknown>[]>;

const SCHEMA = `create table if not exists flacon_vaults (
  key_hash text primary key,
  data jsonb not null,
  version integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
)`;

export const newKey = () => randomBytes(20).toString("hex"); // 160 bits: unguessable, so no password needed
export const isKey = (k: unknown): k is string => typeof k === "string" && /^[0-9a-f]{40}$/.test(k);
const hash = (key: string) => createHash("sha256").update(key).digest("hex"); // a leaked table opens nothing

export class Store {
  private ready: Promise<unknown> | null = null;
  constructor(private query: Query) {}

  private async q(text: string, params: unknown[]) {
    this.ready ??= this.query(SCHEMA, []).catch((e) => { this.ready = null; throw e; });
    await this.ready;
    return this.query(text, params);
  }

  async create(key: string) {
    await this.q("insert into flacon_vaults (key_hash, data) values ($1, $2::jsonb)", [hash(key), JSON.stringify(EMPTY)]);
  }

  async exists(key: string) {
    return (await this.q("select 1 as ok from flacon_vaults where key_hash = $1", [hash(key)])).length > 0;
  }

  /** Merge with what is stored. Compare-and-swap on version, so two devices cannot overwrite each other. */
  async sync(key: string, incoming: Cabinet): Promise<Cabinet | null> {
    for (let attempt = 0; attempt < 6; attempt++) {
      const [row] = await this.q("select data, version from flacon_vaults where key_hash = $1", [hash(key)]);
      if (!row) return null;
      const merged = merge(row.data as Cabinet, incoming);
      const done = await this.q(
        "update flacon_vaults set data = $2::jsonb, version = version + 1, updated_at = now() where key_hash = $1 and version = $3 returning version",
        [hash(key), JSON.stringify(merged), row.version],
      );
      if (done.length) return merged;
    }
    throw new Error("sync contention");
  }
}

let store: Store | null | undefined;
/** null when no database is configured: the app then keeps everything in the browser. */
export function getStore(): Store | null {
  if (store !== undefined) return store;
  const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (!url) return (store = null);
  const sql = neon(url);
  return (store = new Store((text, params) => sql.query(text, params) as Promise<Record<string, unknown>[]>));
}
