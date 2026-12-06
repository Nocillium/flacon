import "server-only";
import { Pool } from "pg";

export type Query = (text: string, params: unknown[]) => Promise<Record<string, unknown>[]>;

/**
 * Safe to run on every cold start. One multi-statement query is one transaction, and the lock lets only one
 * server create tables at a time. The login tables match Better Auth 1.7: compare when upgrading it.
 */
export const SCHEMA = `
select pg_advisory_xact_lock(731902);
create table if not exists flacon_user ("id" text not null primary key, "name" text not null, "email" text not null unique, "emailVerified" boolean not null, "image" text, "createdAt" timestamptz default CURRENT_TIMESTAMP not null, "updatedAt" timestamptz default CURRENT_TIMESTAMP not null);
create table if not exists flacon_session ("id" text not null primary key, "expiresAt" timestamptz not null, "token" text not null unique, "createdAt" timestamptz default CURRENT_TIMESTAMP not null, "updatedAt" timestamptz not null, "ipAddress" text, "userAgent" text, "userId" text not null references flacon_user ("id") on delete cascade);
create table if not exists flacon_account ("id" text not null primary key, "accountId" text not null, "providerId" text not null, "userId" text not null references flacon_user ("id") on delete cascade, "accessToken" text, "refreshToken" text, "idToken" text, "accessTokenExpiresAt" timestamptz, "refreshTokenExpiresAt" timestamptz, "scope" text, "password" text, "createdAt" timestamptz default CURRENT_TIMESTAMP not null, "updatedAt" timestamptz not null);
create table if not exists flacon_verification ("id" text not null primary key, "identifier" text not null, "value" text not null, "expiresAt" timestamptz not null, "createdAt" timestamptz default CURRENT_TIMESTAMP not null, "updatedAt" timestamptz default CURRENT_TIMESTAMP not null);
create index if not exists "flacon_session_userId_idx" on flacon_session ("userId");
create index if not exists "flacon_account_userId_idx" on flacon_account ("userId");
create index if not exists "flacon_verification_identifier_idx" on flacon_verification ("identifier");
create table if not exists flacon_cabinets (user_id text primary key references flacon_user ("id") on delete cascade, data jsonb not null, version integer not null default 0, updated_at timestamptz not null default now());
create table if not exists flacon_profiles (user_id text primary key references flacon_user ("id") on delete cascade, username text not null unique, display text not null, sharing boolean not null default false, show_wishlist boolean not null default false, show_ratings boolean not null default false, suspended boolean not null default false, adult boolean not null default false, seen_at timestamptz not null default now(), created_at timestamptz not null default now());
create table if not exists flacon_hidden (user_id text not null references flacon_user ("id") on delete cascade, item_id text not null, primary key (user_id, item_id));
create table if not exists flacon_likes (owner_id text not null references flacon_profiles on delete cascade, item_id text not null, user_id text not null references flacon_profiles on delete cascade, created_at timestamptz not null default now(), primary key (owner_id, item_id, user_id));
create table if not exists flacon_comments (id text primary key, owner_id text not null references flacon_profiles on delete cascade, item_id text not null, user_id text not null references flacon_profiles on delete cascade, body text not null, created_at timestamptz not null default now());
create table if not exists flacon_blocks (blocker text not null references flacon_user ("id") on delete cascade, blocked text not null references flacon_user ("id") on delete cascade, primary key (blocker, blocked));
create table if not exists flacon_reports (id text primary key, target_id text not null references flacon_profiles on delete cascade, comment_id text, session_id text, body text, reporter_id text references flacon_user ("id") on delete set null, reason text not null, resolved boolean not null default false, created_at timestamptz not null default now(), unique nulls not distinct (reporter_id, target_id, comment_id, session_id));
create table if not exists flacon_sessions (id text primary key, host_id text not null references flacon_profiles on delete cascade, title text not null, place text not null, area text not null, details text not null, starts_at timestamptz not null, ends_at timestamptz not null, zone text not null, capacity integer, going integer not null default 0, cancelled boolean not null default false, changed_at timestamptz, created_at timestamptz not null default now());
create table if not exists flacon_rsvps (session_id text not null references flacon_sessions on delete cascade, user_id text not null references flacon_profiles on delete cascade, created_at timestamptz not null default now(), primary key (session_id, user_id));
create or replace function flacon_free_place() returns trigger language plpgsql as $f$ begin update flacon_sessions set going = greatest(0, going - 1) where id = old.session_id; return null; end $f$;
create or replace trigger flacon_rsvp_gone after delete on flacon_rsvps for each row execute function flacon_free_place();
create index if not exists flacon_sessions_soon on flacon_sessions (ends_at);
create index if not exists flacon_sessions_host on flacon_sessions (host_id, created_at);
create index if not exists flacon_rsvps_user on flacon_rsvps (user_id);
create index if not exists flacon_likes_user on flacon_likes (user_id, created_at);
create index if not exists flacon_comments_item on flacon_comments (owner_id, item_id, created_at);
create index if not exists flacon_comments_user on flacon_comments (user_id, created_at);
create index if not exists flacon_blocks_back on flacon_blocks (blocked);
create table if not exists flacon_app_codes (code text primary key, user_id text not null references flacon_user ("id") on delete cascade, challenge text not null, expires_at timestamptz not null);
`;

let pool: Pool | null | undefined;
let ready: Promise<unknown> | null = null;

/** null when no database is configured. */
export function getPool(): Pool | null {
  if (pool !== undefined) return pool;
  const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (!url) return (pool = null);
  pool = new Pool({ connectionString: url, max: 5, idleTimeoutMillis: 5000, connectionTimeoutMillis: 10_000 });
  pool.on("error", (e) => console.warn("[db] idle connection:", e.message)); // Neon closes idle connections; the pool replaces them
  return pool;
}

export function prepare(): Promise<unknown> {
  const p = getPool();
  if (!p) return Promise.resolve();
  return (ready ??= p.query(SCHEMA).catch((e) => { ready = null; throw e; }));
}
