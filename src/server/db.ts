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
