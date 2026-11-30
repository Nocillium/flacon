import { PGlite } from "@electric-sql/pglite";
import { beforeEach, describe, expect, it } from "vitest";
import { cleanText, nameProblem, suggestHandle, usernameProblem, type Action } from "@/lib/salon";
import type { Item } from "@/lib/types";
import { SCHEMA } from "@/server/db";
import { Refuse, Salon, isAdmin, safePhoto } from "@/server/salon";
import { Store } from "@/server/store";

const item = (id: string, over: Partial<Item> = {}): Item => ({ id, name: `Name ${id}`, house: "House", audience: null, year: null, concentration: null, notes: { top: [], heart: ["rose"], base: [] }, hint: null, photo: null, source: null, shelf: "cabinet", moods: null, rating: 4, addedAt: 1, updatedAt: 1, removed: false, ...over });
let db: PGlite;
const q = async (t: string, p: unknown[]) => (await db.query(t, p)).rows as Record<string, unknown>[];
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const as = (u: string, admin = false) => (a: Action): Promise<any> => new Salon(q, u, admin).run(a);
const refused = async (p: Promise<unknown>) => { try { await p; return 0; } catch (e) { if (e instanceof Refuse) return e.status; throw e; } };
const [ann, bob, cat, boss] = [as("ann"), as("bob"), as("cat"), as("boss", true)];
const join = (w: typeof ann, username: string) => w({ do: "setup", username, display: username.toUpperCase(), adult: true, rules: true });
const view = (w: typeof ann, username = "ann") => w({ do: "view", username });
const say = (w: typeof ann, body: string, itemId = "a1") => w({ do: "comment", username: "ann", itemId, body });

beforeEach(async () => {
  db = new PGlite();
  await db.exec(SCHEMA); await db.exec(SCHEMA);
  for (const u of ["ann", "bob", "cat", "boss"]) await db.query('insert into flacon_user (id, name, email, "emailVerified") values ($1, $2, $3, true)', [u, `Real ${u}`, `${u}@secret.test`]);
  await new Store(q).sync("ann", { profile: { audience: "f", loves: ["citrus"], updatedAt: 1 }, items: [
    item("a1", { photo: { src: "https://imagedelivery.net/x/y/campaign", credit: "evil credit", href: "https://evil.test/" } }),
    item("wish", { shelf: "coveted" }), item("gone", { removed: true }), item("secret"),
    item("up", { photo: { src: `data:image/jpeg;base64,${"A".repeat(500)}`, credit: "Your photo" } }),
    item("pasted", { photo: { src: "https://tracker.test/p.gif", credit: "Linked photo" } }),
  ] });
  await new Store(q).sync("bob", { profile: null, items: [item("b1")] });
  await join(ann, "ann"); await join(bob, "bob"); await join(cat, "cat");
  await ann({ do: "settings", sharing: true });
});

describe("privacy", () => {
  it("is private until sharing is turned on", async () => {
    expect((await bob({ do: "me" })).profile).toEqual({ username: "bob", display: "BOB", sharing: false, showWishlist: false, showRatings: false, suspended: false, adult: false });
    expect(await refused(view(cat, "bob"))).toBe(404);
    expect((await cat({ do: "browse", q: "", page: 0 })).members.map((m: { username: string }) => m.username)).toEqual(["ann"]);
    for (const a of [{ do: "thread" }, { do: "like", on: true }, { do: "comment", body: "x" }] as const) expect(await refused(cat({ ...a, username: "bob", itemId: "b1" } as Action))).toBe(404);
  });
  it("gives private and unknown people the same answer", async () => {
    const msg = async (u: string) => view(cat, u).catch((e: Error) => e.message);
    expect(await msg("bob")).toBe(await msg("nobody"));
  });
  it("leaks nothing beyond the chosen fields", async () => {
    const all = JSON.stringify([await view(cat), await cat({ do: "browse", q: "", page: 0 })]);
    for (const s of ["secret.test", "Real ann", "citrus", "wish", "gone", "data:image", "tracker.test", "evil", '"rating":4', "user_id", "updatedAt", "addedAt"]) expect(all, s).not.toContain(s);
    expect((await view(cat)).items.map((i: Item) => i.id).sort()).toEqual(["a1", "pasted", "secret", "up"]);
  });
  it("shows wishlist and ratings only by their own switches", async () => {
    await ann({ do: "settings", showWishlist: true });
    expect(JSON.stringify(await view(cat))).toContain("wish");
    expect(JSON.stringify(await view(cat))).not.toContain('"rating":4');
    await ann({ do: "settings", showRatings: true });
    expect(JSON.stringify(await view(cat))).toContain('"rating":4');
  });
  it("hides single fragrances everywhere, even from actions", async () => {
    await ann({ do: "hide", itemId: "secret", on: true });
    expect(JSON.stringify([await view(cat), await cat({ do: "browse", q: "", page: 0 })])).not.toContain("secret");
    for (const a of [{ do: "thread" }, { do: "like", on: true }, { do: "comment", body: "x" }] as const) expect(await refused(cat({ ...a, username: "ann", itemId: "secret" } as Action))).toBe(404);
    expect(await refused(cat({ do: "like", username: "ann", itemId: "wish", on: true }))).toBe(404);
  });
  it("stops at once when sharing is turned off, but the owner can still preview", async () => {
    await ann({ do: "settings", sharing: false });
    expect(await refused(view(bob))).toBe(404);
    expect((await view(ann)).mine).toBe(true);
  });
  it("cannot change anyone else's settings or hide anyone else's items", async () => {
    await bob({ do: "hide", itemId: "a1", on: true }); await bob({ do: "settings", sharing: false });
    expect((await view(cat)).items.map((i: Item) => i.id)).toContain("a1");
  });
});

describe("likes and comments", () => {
  it("counts one like per person and undoes it", async () => {
    const like = (w: typeof ann, on: boolean) => w({ do: "like", username: "ann", itemId: "a1", on });
    await like(bob, true); await like(bob, true); expect(await like(cat, true)).toMatchObject({ likes: 2, liked: true });
    expect(await like(bob, false)).toMatchObject({ likes: 1, liked: false });
  });
  it("keeps comments as plain text and refuses empty, long and repeated ones", async () => {
    expect((await say(bob, "<b>hi</b> ‮evil")).comments[0].body).toBe("<b>hi</b> evil");
    expect(await refused(say(bob, " ​ \n"))).toBe(400);
    expect(await refused(say(bob, "x".repeat(501)))).toBe(400);
    expect(await refused(say(bob, "<b>hi</b> evil"))).toBe(409);
  });
  it("lets the writer and the owner remove a comment, and nobody else", async () => {
    const id = (await say(bob, "one")).comments[0].id;
    expect(await refused(cat({ do: "uncomment", id }))).toBe(404);
    await ann({ do: "uncomment", id });
    const id2 = (await say(bob, "two")).comments[0].id;
    await bob({ do: "uncomment", id: id2 });
    expect((await ann({ do: "thread", username: "ann", itemId: "a1" })).comments).toEqual([]);
  });
  it("slows down floods", async () => {
    for (let i = 0; i < 5; i++) await say(bob, `c${i}`);
    expect(await refused(say(bob, "c6"))).toBe(429);
    expect(await refused(say(cat, "fine"))).toBe(0);
  });
  it("needs a username first", async () => {
    expect(await refused(as("boss")({ do: "like", username: "ann", itemId: "a1", on: true }))).toBe(403);
    expect(await refused(view(as("boss")))).toBe(0);
  });
  it("tells the owner once", async () => {
    await say(bob, "lovely"); await cat({ do: "like", username: "ann", itemId: "a1", on: true }); await say(ann, "my own");
    expect((await ann({ do: "me" })).unread).toBe(2);
    expect((await ann({ do: "activity" })).map((e: { kind: string; username: string; item: string }) => `${e.username} ${e.kind} ${e.item}`).sort()).toEqual(["bob comment Name a1", "cat like Name a1"]);
    expect((await ann({ do: "me" })).unread).toBe(0);
    expect((await bob({ do: "activity" }))).toEqual([]);
  });
});

describe("safety", () => {
  it("blocks both ways and clears what they left", async () => {
    await bob({ do: "settings", sharing: true });
    await say(bob, "rude"); await bob({ do: "like", username: "ann", itemId: "a1", on: true }); await cat({ do: "like", username: "ann", itemId: "a1", on: true });
    await ann({ do: "block", username: "bob", on: true });
    expect(await refused(view(bob))).toBe(404); expect(await refused(view(ann, "bob"))).toBe(404);
    expect((await ann({ do: "browse", q: "", page: 0 })).members).toEqual([]);
    expect(await cat({ do: "thread", username: "ann", itemId: "a1" })).toMatchObject({ likes: 1, comments: [] });
    await ann({ do: "block", username: "bob", on: false });
    expect(await refused(view(bob))).toBe(0);
  });
  it("hides a blocked person's comments on other people's pages too", async () => {
    await say(bob, "hello"); await cat({ do: "block", username: "bob", on: true });
    expect((await cat({ do: "thread", username: "ann", itemId: "a1" })).comments).toEqual([]);
    expect((await view(cat)).items.find((i: Item) => i.id === "a1").comments).toBe(0);
  });
  it("keeps moderation to the site owner", async () => {
    for (const a of [{ do: "reports" }, { do: "resolve", reportId: "x", verdict: "suspend" }, { do: "unsuspend", username: "ann" }] as Action[]) expect(await refused(ann(a))).toBe(404);
  });
  it("handles a report from start to finish", async () => {
    const id = (await say(bob, "awful")).comments[0].id;
    await cat({ do: "report", commentId: id, reason: "rude" }); await cat({ do: "report", commentId: id, reason: "again" });
    await bob({ do: "uncomment", id }); // deleting it does not destroy the evidence
    const { reports } = await boss({ do: "reports" });
    expect(reports).toMatchObject([{ username: "bob", body: "awful", reason: "rude" }]);
    expect(JSON.stringify(reports)).not.toMatch(/cat|secret\.test/);
    await say(bob, "more"); await bob({ do: "settings", sharing: true });
    expect((await boss({ do: "resolve", reportId: reports[0].id, verdict: "suspend" }))).toMatchObject({ reports: [], suspended: ["bob"] });
    expect(await refused(say(bob, "still here"))).toBe(403);
    expect(await refused(bob({ do: "settings", sharing: true }))).toBe(403);
    expect(await refused(view(cat, "bob"))).toBe(404);
    expect((await cat({ do: "thread", username: "ann", itemId: "a1" })).comments).toEqual([]);
    await boss({ do: "unsuspend", username: "bob" });
    expect(await refused(say(bob, "sorry"))).toBe(0);
    expect(await refused(view(cat, "bob"))).toBe(404); // sharing does not switch itself back on
  });
  it("does not reveal hidden things through reports", async () => {
    const id = (await say(bob, "x")).comments[0].id;
    await ann({ do: "settings", sharing: false });
    expect(await refused(cat({ do: "report", commentId: id, reason: "r" }))).toBe(404);
  });
  it("deleting an account removes everything of theirs", async () => {
    await say(bob, "bye"); await bob({ do: "like", username: "ann", itemId: "a1", on: true }); await ann({ do: "block", username: "cat", on: true }); await bob({ do: "hide", itemId: "b1", on: true });
    await db.query("delete from flacon_user where id = 'bob'");
    expect(await ann({ do: "thread", username: "ann", itemId: "a1" })).toMatchObject({ likes: 0, comments: [] });
    await db.query("delete from flacon_user where id = 'ann'");
    for (const t of ["profiles", "likes", "comments", "blocks", "hidden"]) expect(JSON.stringify((await db.query(`select * from flacon_${t}`)).rows)).not.toMatch(/"(ann|bob)"/);
  });
});

describe("names and text", () => {
  it.each([["ann_1", true], ["ab", false], ["Ann", false], ["a b", false], ["admin", false], ["_admin_", false], ["flacon", false], ["аnn", false]])("%s", (u, good) => expect(usernameProblem(u) === null).toBe(good));
  it("keeps usernames unique and one per person", async () => {
    expect(await refused(join(as("boss"), "ann"))).toBe(409);
    expect(await refused(join(ann, "ann2"))).toBe(409);
  });
  it("lets names repeat but never handles", async () => {
    await bob({ do: "settings", display: "ANN", sharing: true });
    expect((await view(cat, "bob")).display).toBe("ANN");
    expect((await view(cat)).display).toBe("ANN");
    expect((await cat({ do: "browse", q: "ann", page: 0 })).members.map((m: { username: string }) => m.username).sort()).toEqual(["ann", "bob"]);
    expect((await cat({ do: "browse", q: "@bob", page: 0 })).members.map((m: { username: string }) => m.username)).toEqual(["bob"]);
  });
  it("updates a name everywhere at once", async () => {
    await say(bob, "hi"); await bob({ do: "settings", display: "  New   Bob " });
    expect((await ann({ do: "thread", username: "ann", itemId: "a1" })).comments[0]).toMatchObject({ display: "New Bob", username: "bob" });
    expect((await ann({ do: "activity" }))[0].display).toBe("New Bob");
  });
  it.each([["Chester", true], ["محمد", true], ["María José", true], ["香水", true], ["x".repeat(31), false], ["   ", false], ["\u200b", false], ["🌸", false], ["me@mail.com", false], ["@ann", false], ["ann.com", false], ["0917 123 4567", false], ["Flacon Support", false], ["Moderator", false], ["A d m i n", false], ["Ａｄｍｉｎ", false]])("name %s", (n, good) => expect(nameProblem(n) === null).toBe(good));
  it("enforces the name rules on the server too", async () => {
    expect(await refused(bob({ do: "settings", display: "bob@mail.com" }))).toBe(400);
    expect(await refused(as("boss")({ do: "setup", username: "bossy", display: "Admin", adult: true, rules: true }))).toBe(400);
  });
  it.each(["Chester", "محمد", "a", "Very Long Name Goes Here Now", "__x__"])("suggests a valid handle for %s", (n) => expect(usernameProblem(suggestHandle(n, 12345))).toBeNull());
  it("keeps the reported name and lets the site owner reset it", async () => {
    await bob({ do: "settings", display: "Nasty", sharing: true });
    await cat({ do: "report", username: "bob", reason: "name" });
    await bob({ do: "settings", display: "Innocent" });
    const [r] = (await boss({ do: "reports" })).reports;
    expect(r).toMatchObject({ what: "person", body: "Name at the time: Nasty", display: "Innocent" });
    await boss({ do: "resolve", reportId: r.id, verdict: "remove" });
    expect((await view(cat, "bob")).display).toBe("Renamed member");
  });
  it("never sends anyone's email, to anyone, from any action", async () => {
    await bob({ do: "settings", sharing: true }); await say(bob, "hello");
    const id = (await ann({ do: "thread", username: "ann", itemId: "a1" })).comments[0].id;
    await cat({ do: "report", commentId: id, reason: "r" });
    const all: unknown[] = [await boss({ do: "reports" })];
    for (const w of [ann, bob, cat]) all.push(await w({ do: "me" }), await w({ do: "browse", q: "", page: 0 }), await w({ do: "view", username: "ann" }), await w({ do: "thread", username: "ann", itemId: "a1" }), await w({ do: "activity" }));
    all.push(await ann({ do: "block", username: "bob", on: true }));
    expect(JSON.stringify(all)).not.toMatch(/secret\.test|Real /);
  });
  it("treats search characters as text", async () => {
    for (const s of ["%", "_", "\\", "' or 1=1 --"]) expect((await cat({ do: "browse", q: s, page: 0 })).members.length).toBeLessThanOrEqual(1);
    expect((await cat({ do: "browse", q: "_", page: 0 })).members).toEqual([]);
    expect((await cat({ do: "browse", q: "AN", page: 0 })).members.length).toBe(1);
  });
  it("keeps line breaks and other languages", () => expect(cleanText("  مرحبا\n\n\n\nñandú 👩‍🚀 ")).toBe("مرحبا\n\nñandú 👩‍🚀"));
  it("accepts only known photo hosts", () => {
    for (const src of ["https://tracker.test/a.png", "https://imagedelivery.net.evil.test/a", "https://imagedelivery.net@evil.test/a", "data:image/png;base64,AA"]) expect(safePhoto({ src })).toBeNull();
    expect(safePhoto({ src: "https://imagedelivery.net/a", credit: "x", href: "https://evil.test" })).toEqual({ src: "https://imagedelivery.net/a", credit: "Scento" });
  });
});

it.each([
  ["a.b@gmail.com", "a.b@gmail.com", true], ["ab@gmail.com", "a.b@gmail.com", true], ["A.B@Gmail.com", " ab@gmail.com ", true], ["x@y.com", "a@b.com, x@y.com", true],
  ["ab@y.com", "a.b@y.com", false], ["ba@gmail.com", "ab@gmail.com", false], ["ab@gmail.com.evil.com", "ab@gmail.com", false], ["", "", false], ["x@y.com", "", false], ["x@y.com", ",", false],
])("moderator %s against %s", (email, list, yes) => {
  expect(isAdmin({ email, emailVerified: true }, list)).toBe(yes);
  expect(isAdmin({ email, emailVerified: false }, list)).toBe(false);
});
