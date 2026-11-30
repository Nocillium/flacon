import { PGlite } from "@electric-sql/pglite";
import { beforeEach, describe, expect, it } from "vitest";
import type { Action } from "@/lib/salon";
import { SCHEMA } from "@/server/db";
import { Refuse, Salon } from "@/server/salon";

let db: PGlite;
const q = async (t: string, p: unknown[]) => (await db.query(t, p)).rows as Record<string, unknown>[];
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const as = (u: string, admin = false) => (a: Action): Promise<any> => new Salon(q, u, admin).run(a);
type W = ReturnType<typeof as>;
const refused = async (p: Promise<unknown>) => { try { await p; return 0; } catch (e) { if (e instanceof Refuse) return e.status; throw e; } };
const [ann, bob, cat, kid, boss] = [as("ann"), as("bob"), as("cat"), as("kid"), as("boss", true)];
const HOUR = 3_600_000, soon = () => Date.now() + 48 * HOUR;
const host = (w: W, over: object = {}) => w({ do: "host", title: "Niche night", place: "Central Café", area: "Manila", details: "Bring strips", starts: soon(), hours: 2, zone: "Asia/Manila", capacity: null, publicPlace: true, ...over } as Action);
const list = async (w: W, mode: "upcoming" | "mine" = "upcoming", s = "") => (await w({ do: "sessions", mode, q: s, page: 0 })).list;
const go = (w: W, id: string, on = true) => w({ do: "rsvp", id, on });
const see = (w: W, id: string) => w({ do: "session", id });

beforeEach(async () => {
  db = new PGlite();
  await db.exec(SCHEMA); await db.exec(SCHEMA);
  for (const u of ["ann", "bob", "cat", "kid", "boss"]) {
    await db.query('insert into flacon_user (id, name, email, "emailVerified") values ($1, $2, $3, true)', [u, `Real ${u}`, `${u}@secret.test`]);
    await as(u)({ do: "setup", username: u === "boss" ? "bossy" : u, display: "Same Name", adult: true, rules: true });
    if (u !== "kid") await as(u)({ do: "adult", adult: true });
  }
});

describe("who may see sessions", () => {
  it("needs the 18+ confirmation for everything, and nothing leaks without it", async () => {
    const { id } = await host(ann);
    for (const a of [{ do: "sessions", mode: "upcoming", q: "", page: 0 }, { do: "session", id }, { do: "rsvp", id, on: true }, { do: "cancel", id }, { do: "report", sessionId: id, reason: "x" }] as Action[]) expect(await refused(kid(a)), a.do).toBe(403);
    expect(await refused(host(kid))).toBe(403);
    expect(await refused(list(as("nobody")))).toBe(403);
  });
  it("shows sessions without sharing anyone's collection or identity", async () => {
    const s = await host(ann);
    await go(bob, s.id);
    const seen = JSON.stringify([await list(cat), await see(cat, s.id)]);
    for (const x of ["secret.test", "Real ", "bob", "user_id", "host_id"]) expect(seen, x).not.toContain(x);
    expect((await see(cat, s.id))).toMatchObject({ count: 1, names: [], linked: false, host: { username: "ann", display: "Same Name" } });
    expect((await see(ann, s.id)).names).toEqual([{ username: "bob", display: "Same Name" }]);
    expect(await refused(cat({ do: "view", username: "ann" }))).toBe(404);
  });
  it("searches title, place and city as plain text", async () => {
    await host(ann); await host(bob, { title: "Oud hour", area: "Cebu" });
    expect((await list(cat, "upcoming", "cebu")).map((s: { title: string }) => s.title)).toEqual(["Oud hour"]);
    expect((await list(cat, "upcoming", "café")).length).toBe(2);
    for (const s of ["%", "_", "' or 1=1"]) expect(await list(cat, "upcoming", s)).toEqual([]);
  });
});

describe("hosting", () => {
  it.each([
    ["past", { starts: Date.now() - HOUR }], ["too soon", { starts: Date.now() + 60_000 }], ["too far", { starts: Date.now() + 400 * 24 * HOUR }],
    ["bad zone", { zone: "Mars/Base" }], ["blank title", { title: " ​ " }], ["blank place", { place: "" }], ["long title", { title: "x".repeat(81) }],
    ["phone number", { details: "call 0917 123 4567" }], ["email", { details: "mail me@x.com" }], ["link", { details: "see https://x.com" }], ["handle link", { place: "t.me/abc" }],
  ])("refuses %s", async (_, over) => expect(await refused(host(ann, over))).toBe(400));
  it("allows ordinary numbers", async () => expect(await refused(host(ann, { place: "Shop 12, Level 3", details: "Bring 5 to 10 samples, 2 ml each. Meet at 14:00." }))).toBe(0));
  it("lets only the host edit or cancel", async () => {
    const { id } = await host(ann);
    expect(await refused(host(bob, { id, title: "Hijacked" }))).toBe(404);
    expect(await refused(bob({ do: "cancel", id }))).toBe(404);
    expect((await host(ann, { id, title: "Renamed" })).title).toBe("Renamed");
    expect((await ann({ do: "cancel", id })).cancelled).toBe(true);
    expect(await refused(host(ann, { id, title: "Back" }))).toBe(409);
    expect(await list(cat)).toEqual([]);
  });
  it("limits how many one person posts", async () => {
    for (let i = 0; i < 3; i++) await host(ann, { title: `S${i}` });
    expect(await refused(host(ann))).toBe(429);
  });
  it("drops finished sessions, soonest first", async () => {
    const a = await host(ann, { starts: soon() + HOUR }), b = await host(bob, { starts: soon() });
    expect((await list(cat)).map((s: { id: string }) => s.id)).toEqual([b.id, a.id]);
    await db.query("update flacon_sessions set starts_at = now() - interval '3 hours', ends_at = now() - interval '1 hour' where id = $1", [b.id]);
    expect((await list(cat)).map((s: { id: string }) => s.id)).toEqual([a.id]);
    expect(await refused(go(cat, b.id))).toBe(409);
  });
});

describe("going", () => {
  it("counts each person once and frees the place when they leave", async () => {
    const { id } = await host(ann, { capacity: 1 });
    await go(bob, id); expect((await go(bob, id)).count).toBe(1);
    expect(await refused(go(cat, id))).toBe(409);
    expect((await go(bob, id, false)).count).toBe(0);
    await go(bob, id, false);
    expect(await go(cat, id)).toMatchObject({ count: 1, going: true, full: true });
  });
  it("never overbooks when people join together", async () => {
    const { id } = await host(ann, { capacity: 1 });
    const r = await Promise.all([bob, cat, boss].map((w) => refused(go(w, id))));
    expect(r.filter((x) => x === 0).length).toBe(1);
    expect((await see(ann, id)).count).toBe(1);
  });
  it("does not let a host join their own or shrink below who is going", async () => {
    const { id } = await host(ann, { capacity: 5 });
    expect(await refused(go(ann, id))).toBe(400);
    await go(bob, id); await go(cat, id);
    expect(await refused(host(ann, { id, capacity: 1 }))).toBe(400);
  });
  it("frees the place when an account is deleted", async () => {
    const { id } = await host(ann, { capacity: 1 });
    await go(bob, id);
    await db.query("delete from flacon_user where id = 'bob'");
    expect((await go(cat, id)).count).toBe(1);
    await db.query("delete from flacon_user where id = 'ann'");
    expect((await db.query("select * from flacon_sessions")).rows).toEqual([]);
    expect((await db.query("select * from flacon_rsvps")).rows).toEqual([]);
  });
  it("tells the host who joined and guests what changed", async () => {
    const { id } = await host(ann);
    await go(bob, id);
    expect((await ann({ do: "activity" })).map((e: { kind: string; username: string }) => [e.kind, e.username])).toEqual([["going", "bob"]]);
    expect((await bob({ do: "me" })).unread).toBe(0);
    await host(ann, { id, place: "Other Café" });
    expect((await bob({ do: "me" })).unread).toBe(1);
    expect((await bob({ do: "activity" }))[0]).toMatchObject({ kind: "changed", item: "Niche night" });
    await ann({ do: "cancel", id });
    expect((await bob({ do: "activity" }))[0]).toMatchObject({ kind: "cancelled", fresh: true });
    expect((await list(bob, "mine"))[0]).toMatchObject({ cancelled: true });
    expect((await cat({ do: "activity" }))).toEqual([]);
  });
});

describe("safety", () => {
  it("separates blocked people completely", async () => {
    const a = await host(ann), b = await host(bob, { title: "Bob's" });
    await go(bob, a.id);
    await ann({ do: "block", username: "bob", on: true });
    expect((await see(ann, a.id)).count).toBe(0);
    for (const p of [see(bob, a.id), go(bob, a.id), see(ann, b.id), go(ann, b.id)]) expect(await refused(p)).toBe(404);
    expect((await list(ann)).map((s: { id: string }) => s.id)).toEqual([a.id]);
    expect((await list(bob, "mine")).map((s: { id: string }) => s.id)).toEqual([b.id]);
  });
  it("also takes the blocker off the blocked person's session", async () => {
    const b = await host(bob); await go(ann, b.id);
    await ann({ do: "block", username: "bob", on: true });
    expect((await see(bob, b.id)).names).toEqual([]);
  });
  it("lets the site owner remove a reported session, keeping its wording", async () => {
    const { id } = await host(ann, { title: "Bad idea" });
    expect(await refused(ann({ do: "report", sessionId: id, reason: "x" }))).toBe(400);
    await cat({ do: "report", sessionId: id, reason: "unsafe" });
    await host(ann, { id, title: "Innocent" });
    const { reports } = await boss({ do: "reports" });
    expect(reports[0]).toMatchObject({ username: "ann", what: "session", reason: "unsafe" });
    expect(reports[0].body).toContain("Bad idea");
    await boss({ do: "resolve", reportId: reports[0].id, verdict: "remove" });
    expect(await list(cat)).toEqual([]);
    expect(await refused(see(cat, id))).toBe(404);
  });
  it("hides everything a suspended host posted and stops them posting or joining", async () => {
    const a = await host(ann), b = await host(bob);
    await cat({ do: "report", sessionId: a.id, reason: "r" });
    await boss({ do: "resolve", reportId: (await boss({ do: "reports" })).reports[0].id, verdict: "suspend" });
    expect((await list(cat)).map((s: { id: string }) => s.id)).toEqual([b.id]);
    expect(await refused(host(ann))).toBe(403);
    expect(await refused(go(ann, b.id))).toBe(403);
  });
});
