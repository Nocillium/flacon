import "server-only";
import { randomUUID } from "node:crypto";
import { cleanName, cleanText, nameProblem, usernameProblem, type Action, type Comment, type Event, hasContact, type Me, type Member, type Report, type Session, type Shared, type SharedItem, type Thread, type Who } from "@/lib/salon";
import { ItemSchema, type Photo } from "@/lib/types";
import type { Query } from "./db";

export class Refuse extends Error { constructor(readonly status: number, message: string) { super(message); } }
const gone = () => new Refuse(404, "That collection is not shared, or does not exist."); // same words for both, so neither can be told apart
type Row = Record<string, unknown>;
type Profile = { user_id: string; username: string; display: string; sharing: boolean; show_wishlist: boolean; show_ratings: boolean; suspended: boolean; adult: boolean };
const PAGE = 18;
const who = (r: Row | Profile): Who => ({ username: r.username as string, display: r.display as string });

/** Only photos from the sources the app itself uses. A pasted link would let its host log every visitor; an upload may be personal. */
const PHOTO_HOSTS: Record<string, string> = { "imagedelivery.net": "Scento", "images.openbeautyfacts.org": "Open Beauty Facts, CC BY-SA", "upload.wikimedia.org": "Wikimedia Commons", "thumb.wikimedia.org": "Wikimedia Commons", "cdn.fragella.com": "Fragella" };
const PAGE_HOSTS = new Set(["www.scento.com", "world.openbeautyfacts.org", "commons.wikimedia.org", "fragella.com"]);
const urlOf = (s: string) => { try { return new URL(s); } catch { return null; } };
export function safePhoto(p: Photo | null): Photo | null {
  const u = p && urlOf(p.src), credit = u?.protocol === "https:" ? PHOTO_HOSTS[u.host] : undefined;
  if (!p || !credit) return null;
  const h = p.href ? urlOf(p.href) : null;
  const known = h?.protocol === "https:" && PAGE_HOSTS.has(h.host);
  return { src: p.src, credit: known && h.host === "commons.wikimedia.org" && p.credit ? p.credit : credit, ...(known ? { href: p.href } : {}) };
}

/* Items as stored, minus uploaded images, so a shared page never loads megabytes it will not show. */
const ITEMS = `select case when i->'photo'->>'src' like 'data:%' then jsonb_set(i, '{photo}', 'null') else i end as item
  from flacon_cabinets c, jsonb_array_elements(c.data->'items') i
  where c.user_id = $1 and (i->>'removed')::boolean = false
    and not exists (select 1 from flacon_hidden h where h.user_id = $1 and h.item_id = i->>'id')`;
const BLOCKED = (a: string, b: string) => `exists (select 1 from flacon_blocks k where (k.blocker = ${a} and k.blocked = ${b}) or (k.blocker = ${b} and k.blocked = ${a}))`;

/** Gmail delivers with or without dots, and Google may report either. Other providers treat dots as different people. */
const mailbox = (e: string) => { const [name, host] = e.trim().toLowerCase().split("@"); return host === "gmail.com" ? `${name.replace(/\./g, "")}@${host}` : `${name}@${host}`; };
/** Who moderates: a comma-separated list, matched only against an address Google has verified. */
export const isAdmin = (u: { email: string; emailVerified: boolean }, list = "") => u.emailVerified && list.split(",").filter((x) => x.includes("@")).some((x) => mailbox(x) === mailbox(u.email));

export class Salon {
  constructor(private q: Query, private user: string, private admin: boolean) {}

  run(a: Action): Promise<unknown> {
    switch (a.do) {
      case "me": return this.me();
      case "setup": return this.setup(a.username, a.display);
      case "settings": return this.settings(a);
      case "hide": return this.hide(a.itemId, a.on);
      case "browse": return this.browse(a.q, a.page);
      case "view": return this.view(a.username);
      case "thread": return this.thread(a.username, a.itemId);
      case "like": return this.like(a.username, a.itemId, a.on);
      case "comment": return this.comment(a.username, a.itemId, a.body);
      case "uncomment": return this.uncomment(a.id);
      case "report": return this.report(a);
      case "block": return this.block(a.username, a.on);
      case "adult": return this.confirmAdult();
      case "sessions": return this.sessions(a.mode, a.q, a.page);
      case "session": return this.session(a.id);
      case "host": return this.host(a);
      case "cancel": return this.cancel(a.id);
      case "rsvp": return this.rsvp(a.id, a.on);
      case "activity": return this.activity();
      case "reports": return this.reports();
      case "resolve": return this.resolve(a.reportId, a.verdict);
      case "unsuspend": return this.unsuspend(a.username);
    }
  }

  private async one(sql: string, p: unknown[]): Promise<Row | undefined> { return (await this.q(sql, p))[0]; }
  private async mine() { return (await this.one("select * from flacon_profiles where user_id = $1", [this.user])) as Profile | undefined; }
  private async named(username: string) { return (await this.one("select * from flacon_profiles where username = $1", [username])) as Profile | undefined; }

  /** Taking part needs a name and agreement to the rules, and not being suspended. */
  private async member() {
    const p = await this.mine();
    if (!p) throw new Refuse(403, "Choose a name in Collections first.");
    if (p.suspended) throw new Refuse(403, "Your access to Collections and Events is suspended.");
    return p;
  }

  /** The one gate to anybody's collection. Everything that reads or touches one passes through here. */
  private async open(username: string, ownToo = false): Promise<Profile> {
    const p = await this.named(username);
    if (!p) throw gone();
    if (p.user_id === this.user && ownToo) return p;
    if (!p.sharing || p.suspended) throw gone();
    if (p.user_id !== this.user && (await this.one(`select 1 as x where ${BLOCKED("$1::text", "$2::text")}`, [this.user, p.user_id]))) throw gone();
    return p;
  }

  private async items(p: Profile): Promise<SharedItem[]> {
    return (await this.q(ITEMS, [p.user_id])).flatMap((r) => {
      const parsed = ItemSchema.safeParse(r.item);
      if (!parsed.success || (parsed.data.shelf === "coveted" && !p.show_wishlist)) return [];
      const i = parsed.data;
      // Named field by field: anything added to an item later stays private until someone adds it here.
      return [{ id: i.id, name: i.name, house: i.house, year: i.year, concentration: i.concentration, audience: i.audience, notes: i.notes, hint: i.hint, moods: i.moods, shelf: i.shelf, photo: safePhoto(i.photo), source: null, rating: p.show_ratings ? i.rating : 0, likes: 0, comments: 0, liked: false, addedAt: i.addedAt }];
    }).sort((a, b) => b.addedAt - a.addedAt).map(({ addedAt: _, ...i }) => i);
  }
  private async item(p: Profile, itemId: string) {
    const i = (await this.items(p)).find((x) => x.id === itemId);
    if (!i) throw new Refuse(404, "That fragrance is no longer shared.");
    return i;
  }

  private async me(): Promise<Me> {
    const p = await this.mine();
    const [unread, hidden, blocked] = await Promise.all([
      p ? this.one(`select count(*)::int as n from (${this.events("e.created_at > p.seen_at")}) x`, [this.user]) : undefined,
      this.q("select item_id from flacon_hidden where user_id = $1", [this.user]),
      this.q("select p.username, p.display from flacon_blocks b join flacon_profiles p on p.user_id = b.blocked where b.blocker = $1 order by p.username", [this.user]),
    ]);
    return {
      profile: p ? { ...who(p), sharing: p.sharing, showWishlist: p.show_wishlist, showRatings: p.show_ratings, suspended: p.suspended, adult: p.adult } : null,
      unread: Number(unread?.n ?? 0), hidden: hidden.map((r) => r.item_id as string), blocked: blocked.map(who), admin: this.admin,
    };
  }

  private async setup(username: string, display: string) {
    const bad = nameProblem(display) ?? usernameProblem(username);
    if (bad) throw new Refuse(400, bad);
    if (await this.mine()) throw new Refuse(409, "You already have a handle.");
    const made = await this.q("insert into flacon_profiles (user_id, username, display) select id, $2, $3 from flacon_user where id = $1 on conflict do nothing returning 1 as ok", [this.user, username, cleanName(display)]);
    if (!made.length) throw new Refuse(409, "That handle is taken. Change it a little.");
    return this.me();
  }

  private async settings(s: { display?: string; sharing?: boolean; showWishlist?: boolean; showRatings?: boolean }) {
    // Anyone may make themselves more private; only members in good standing may share.
    const p = await this.mine();
    if (!p) throw new Refuse(403, "Choose a name in Collections first.");
    if (p.suspended && s.sharing) throw new Refuse(403, "Your access to Collections and Events is suspended.");
    if (s.display !== undefined) {
      const bad = p.suspended ? "Your access to Collections and Events is suspended." : nameProblem(s.display);
      if (bad) throw new Refuse(p.suspended ? 403 : 400, bad);
    }
    await this.q("update flacon_profiles set display = coalesce($5, display), sharing = coalesce($2, sharing), show_wishlist = coalesce($3, show_wishlist), show_ratings = coalesce($4, show_ratings) where user_id = $1", [this.user, s.sharing ?? null, s.showWishlist ?? null, s.showRatings ?? null, s.display === undefined ? null : cleanName(s.display)]);
    return this.me();
  }

  private async hide(itemId: string, on: boolean) {
    if (on) {
      if (Number((await this.one("select count(*)::int as n from flacon_hidden where user_id = $1", [this.user]))!.n) >= 2000) throw new Refuse(429, "That is the most that can be hidden.");
      await this.q("insert into flacon_hidden (user_id, item_id) values ($1, $2) on conflict do nothing", [this.user, itemId]);
    } else await this.q("delete from flacon_hidden where user_id = $1 and item_id = $2", [this.user, itemId]);
    return this.me();
  }

  private async browse(q: string, page: number): Promise<{ members: Member[]; more: boolean }> {
    const text = cleanName(q).replace(/^@/, "").replace(/[\\%_]/g, "\\$&");
    const rows = (await this.q(`select p.* from flacon_profiles p join flacon_cabinets c on c.user_id = p.user_id
      where p.sharing and not p.suspended and p.user_id <> $1 and (p.username like lower($2) || '%' or p.display ilike '%' || $2 || '%') and not ${BLOCKED("$1::text", "p.user_id")}
      order by c.updated_at desc, p.username limit $3 offset $4`, [this.user, text, PAGE + 1, page * PAGE])) as unknown as Profile[];
    const members = await Promise.all(rows.slice(0, PAGE).map(async (p) => {
      const items = await this.items(p), owned = items.filter((i) => i.shelf === "cabinet");
      const best = [...owned].sort((a, b) => Number(!!b.photo) - Number(!!a.photo));
      return { ...who(p), count: owned.length, covers: best.slice(0, 3).map(({ name, house, notes, photo }) => ({ name, house, notes, photo })) };
    }));
    return { members, more: rows.length > PAGE };
  }

  private async view(username: string): Promise<Shared> {
    const p = await this.open(username, true);
    const [items, likes, comments] = await Promise.all([
      this.items(p),
      this.q("select l.item_id, count(*)::int as n, bool_or(l.user_id = $2) as mine from flacon_likes l join flacon_profiles a on a.user_id = l.user_id where l.owner_id = $1 and not a.suspended group by l.item_id", [p.user_id, this.user]),
      this.q(`select c.item_id, count(*)::int as n from flacon_comments c join flacon_profiles a on a.user_id = c.user_id where c.owner_id = $1 and not a.suspended and not ${BLOCKED("$2::text", "c.user_id")} group by c.item_id`, [p.user_id, this.user]),
    ]);
    const L = new Map(likes.map((r) => [r.item_id, r])), C = new Map(comments.map((r) => [r.item_id, r]));
    return { ...who(p), mine: p.user_id === this.user, sharing: p.sharing, items: items.map((i) => ({ ...i, likes: Number(L.get(i.id)?.n ?? 0), liked: L.get(i.id)?.mine === true, comments: Number(C.get(i.id)?.n ?? 0) })) };
  }

  private async thread(username: string, itemId: string): Promise<Thread> {
    const p = await this.open(username, true);
    await this.item(p, itemId);
    return this.threadOf(p, itemId);
  }
  private async threadOf(p: Profile, itemId: string): Promise<Thread> {
    const [likes, rows] = await Promise.all([
      this.one("select count(*)::int as n, coalesce(bool_or(l.user_id = $3), false) as mine from flacon_likes l join flacon_profiles a on a.user_id = l.user_id where l.owner_id = $1 and l.item_id = $2 and not a.suspended", [p.user_id, itemId, this.user]),
      this.q(`select c.id, c.user_id, c.body, c.created_at, a.username, a.display, a.sharing from flacon_comments c join flacon_profiles a on a.user_id = c.user_id
        where c.owner_id = $1 and c.item_id = $2 and not a.suspended and not ${BLOCKED("$3::text", "c.user_id")} order by c.created_at desc limit 200`, [p.user_id, itemId, this.user]),
    ]);
    const comments: Comment[] = rows.reverse().map((r) => ({ ...who(r), id: r.id as string, linked: r.sharing === true, mine: r.user_id === this.user, canRemove: r.user_id === this.user || p.user_id === this.user, body: r.body as string, at: new Date(r.created_at as string).getTime() }));
    return { likes: Number(likes!.n), liked: likes!.mine === true, comments };
  }

  private async limit(table: string, column: string, perMinute: number, perDay: number) {
    const r = (await this.one(`select count(*) filter (where created_at > now() - interval '1 minute')::int as m, count(*)::int as d from ${table} where ${column} = $1 and created_at > now() - interval '1 day'`, [this.user]))!;
    if (Number(r.m) >= perMinute || Number(r.d) >= perDay) throw new Refuse(429, "That is a lot at once. Wait a little and try again.");
  }

  private async like(username: string, itemId: string, on: boolean): Promise<Thread> {
    await this.member();
    const p = await this.open(username);
    await this.item(p, itemId);
    if (on) {
      await this.limit("flacon_likes", "user_id", 60, 1000);
      await this.q("insert into flacon_likes (owner_id, item_id, user_id) values ($1, $2, $3) on conflict do nothing", [p.user_id, itemId, this.user]);
    } else await this.q("delete from flacon_likes where owner_id = $1 and item_id = $2 and user_id = $3", [p.user_id, itemId, this.user]);
    return this.threadOf(p, itemId);
  }

  private async comment(username: string, itemId: string, raw: string): Promise<Thread> {
    await this.member();
    const body = cleanText(raw);
    if (!body) throw new Refuse(400, "Write something first.");
    if (body.length > 500) throw new Refuse(400, "Keep comments to 500 characters.");
    const p = await this.open(username);
    await this.item(p, itemId);
    await this.limit("flacon_comments", "user_id", 5, 100);
    if (await this.one("select 1 as x from flacon_comments where user_id = $1 and owner_id = $2 and item_id = $3 and body = $4 and created_at > now() - interval '1 hour'", [this.user, p.user_id, itemId, body])) throw new Refuse(409, "You already said that here.");
    await this.q("insert into flacon_comments (id, owner_id, item_id, user_id, body) values ($1, $2, $3, $4, $5)", [randomUUID(), p.user_id, itemId, this.user, body]);
    return this.threadOf(p, itemId);
  }

  /** Writers remove their own; owners remove anything on their collection. */
  private async uncomment(id: string) {
    const done = await this.q("delete from flacon_comments where id = $1 and (user_id = $2 or owner_id = $2) returning 1 as ok", [id, this.user]);
    if (!done.length) throw new Refuse(404, "That comment is no longer here.");
    return { ok: true };
  }

  /* ---------- events: in-person sniff sessions ---------- */
  private async confirmAdult() {
    await this.member();
    await this.q("update flacon_profiles set adult = true where user_id = $1", [this.user]);
    return this.me();
  }
  private async guest() {
    const p = await this.member();
    if (!p.adult) throw new Refuse(403, "Confirm that you are 18 or older first.");
    return p;
  }
  private readonly SESSION = `select s.*, h.username, h.display, h.sharing, exists (select 1 from flacon_rsvps r where r.session_id = s.id and r.user_id = $1) as joined
    from flacon_sessions s join flacon_profiles h on h.user_id = s.host_id
    where not h.suspended and not ${BLOCKED("$1::text", "s.host_id")}`;
  private shape(r: Row, names: Who[] = []): Session {
    const at = (k: string) => new Date(r[k] as string).getTime();
    const capacity = r.capacity as number | null, n = Number(r.going);
    return { id: r.id as string, host: who(r), linked: r.sharing === true, mine: r.host_id === this.user, title: r.title as string, place: r.place as string, area: r.area as string, details: r.details as string, starts: at("starts_at"), ends: at("ends_at"), zone: r.zone as string, capacity, count: n, full: capacity !== null && n >= capacity, going: r.joined === true, names, cancelled: r.cancelled === true, changed: r.changed_at !== null };
  }
  private async sessions(mode: "upcoming" | "mine", q: string, page: number): Promise<{ list: Session[]; more: boolean }> {
    await this.guest();
    const like = `%${cleanText(q).replace(/[\\%_]/g, "\\$&")}%`;
    const scope = mode === "upcoming" ? "not s.cancelled" : "(s.host_id = $1 or exists (select 1 from flacon_rsvps r where r.session_id = s.id and r.user_id = $1))";
    const rows = await this.q(`${this.SESSION} and s.ends_at > now() and ${scope} and (s.title ilike $2 or s.place ilike $2 or s.area ilike $2) order by s.starts_at, s.id limit $3 offset $4`, [this.user, like, PAGE + 1, page * PAGE]);
    return { list: rows.slice(0, PAGE).map((r) => this.shape(r)), more: rows.length > PAGE };
  }
  private async found(id: string): Promise<Row> {
    const r = await this.one(`${this.SESSION} and s.id = $2`, [this.user, id]);
    if (!r) throw new Refuse(404, "That event is no longer here.");
    return r;
  }
  private async session(id: string): Promise<Session> {
    await this.guest();
    const r = await this.found(id);
    if (r.host_id !== this.user) return this.shape(r); // only the host learns who is coming
    const names = await this.q("select p.username, p.display from flacon_rsvps r join flacon_profiles p on p.user_id = r.user_id where r.session_id = $1 and not p.suspended order by r.created_at", [id]);
    return this.shape(r, names.map(who));
  }
  private async host(a: { id?: string; title: string; place: string; area: string; details: string; starts: number; hours: number; zone: string; capacity: number | null }) {
    await this.guest();
    const line = (s: string) => cleanText(s).replace(/\s+/g, " ");
    const [title, place, area, details] = [line(a.title), line(a.place), line(a.area), cleanText(a.details)];
    if (!title || !place || !area) throw new Refuse(400, "Add a title, a place and a city.");
    if (title.length > 80 || place.length > 120 || area.length > 80 || details.length > 600) throw new Refuse(400, "Some of that is too long. Shorten it and try again.");
    if ([title, place, area, details].some(hasContact)) throw new Refuse(400, "Leave out phone numbers, emails and links. Everyone signed in can read this.");
    const ahead = a.starts - Date.now();
    if (ahead < 15 * 60_000) throw new Refuse(400, "Choose a time at least 15 minutes from now.");
    if (ahead > 183 * 86_400_000) throw new Refuse(400, "Choose a date within the next six months.");
    try { new Intl.DateTimeFormat("en", { timeZone: a.zone }); } catch { throw new Refuse(400, "That time zone is not recognised."); }
    const values = [title, place, area, details, new Date(a.starts).toISOString(), new Date(a.starts + a.hours * 3_600_000).toISOString(), a.zone, a.capacity];
    if (a.id) {
      const r = await this.found(a.id);
      if (r.host_id !== this.user) throw new Refuse(404, "That event is no longer here.");
      if (r.cancelled) throw new Refuse(409, "This event was cancelled. Post a new one instead.");
      if (a.capacity !== null && a.capacity < Number(r.going)) throw new Refuse(400, `${r.going} people are already going, so the limit cannot be lower.`);
      await this.q("update flacon_sessions set title = $3, place = $4, area = $5, details = $6, starts_at = $7, ends_at = $8, zone = $9, capacity = $10, changed_at = now() where id = $1 and host_id = $2 and not cancelled", [a.id, this.user, ...values]);
      return this.session(a.id);
    }
    await this.limit("flacon_sessions", "host_id", 3, 3);
    if (Number((await this.one("select count(*)::int as n from flacon_sessions where host_id = $1 and ends_at > now() and not cancelled", [this.user]))!.n) >= 10) throw new Refuse(429, "You already have ten events planned.");
    await this.q("delete from flacon_sessions where ends_at < now() - interval '90 days'", []); // where people met is not kept forever
    const id = randomUUID();
    await this.q("insert into flacon_sessions (id, host_id, title, place, area, details, starts_at, ends_at, zone, capacity) values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)", [id, this.user, ...values]);
    return this.session(id);
  }
  private async cancel(id: string) {
    await this.guest();
    const done = await this.q("update flacon_sessions set cancelled = true, changed_at = now() where id = $1 and host_id = $2 and not cancelled returning 1 as ok", [id, this.user]);
    if (!done.length) throw new Refuse(404, "That event is no longer here.");
    return this.session(id);
  }
  private async rsvp(id: string, on: boolean) {
    await this.guest();
    const r = await this.found(id);
    if (r.host_id === this.user) throw new Refuse(400, "You are the host.");
    if (!on) await this.q("delete from flacon_rsvps where session_id = $1 and user_id = $2", [id, this.user]);
    else if (!r.joined) {
      if (r.cancelled || new Date(r.ends_at as string).getTime() < Date.now()) throw new Refuse(409, "That event is over or cancelled.");
      try {
        // One statement: the row lock re-checks the limit, so the last place cannot go to two people.
        const made = await this.q(`with up as (update flacon_sessions set going = going + 1 where id = $1 and not cancelled and ends_at > now() and (capacity is null or going < capacity) returning id)
          insert into flacon_rsvps (session_id, user_id) select id, $2 from up returning 1 as ok`, [id, this.user]);
        if (!made.length) throw new Refuse(409, "That event just filled up.");
      } catch (e) { if ((e as { code?: string }).code !== "23505") throw e; } // already going, from another tab
    }
    return this.session(id);
  }

  private async report(a: { commentId?: string; sessionId?: string; username?: string; reason: string }) {
    const reason = cleanText(a.reason).slice(0, 300);
    if (!reason) throw new Refuse(400, "Say briefly what is wrong.");
    await this.limit("flacon_reports", "reporter_id", 5, 20);
    let target: string, commentId: string | null = null, sessionId: string | null = null, body: string | null = null, named: string | null = null;
    if (a.commentId) {
      const c = await this.one("select c.*, p.username as owner_name from flacon_comments c join flacon_profiles p on p.user_id = c.owner_id where c.id = $1", [a.commentId]);
      if (!c) throw new Refuse(404, "That comment is no longer here.");
      await this.open(c.owner_name as string, true); // only what the reporter can see
      target = c.user_id as string; commentId = a.commentId; body = c.body as string;
    } else if (a.sessionId) {
      await this.guest();
      const r = await this.found(a.sessionId);
      target = r.host_id as string; sessionId = a.sessionId; body = `${r.title}\n${r.place}, ${r.area}\n${r.details}`.trim();
    } else if (a.username) {
      const p = await this.open(a.username);
      target = p.user_id; named = p.display;
    }
    else throw new Refuse(400, "Choose what to report.");
    if (target === this.user) throw new Refuse(400, "That is your own.");
    // The wording is copied, so deleting the comment does not erase the evidence.
    await this.q("insert into flacon_reports (id, target_id, comment_id, session_id, body, reporter_id, reason) values ($1, $2, $3, $4, $5, $6, $7) on conflict do nothing", [randomUUID(), target, commentId, sessionId, body ?? (named && `Name at the time: ${named}`), this.user, reason]);
    return { ok: true };
  }

  private async block(username: string, on: boolean) {
    const p = await this.named(username);
    if (!p) throw gone();
    if (p.user_id === this.user) throw new Refuse(400, "That is you.");
    if (on) {
      await this.q("insert into flacon_blocks (blocker, blocked) values ($1, $2) on conflict do nothing", [this.user, p.user_id]);
      await this.q("delete from flacon_comments where owner_id = $1 and user_id = $2", [this.user, p.user_id]);
      await this.q("delete from flacon_likes where owner_id = $1 and user_id = $2", [this.user, p.user_id]);
      await this.q("delete from flacon_rsvps r using flacon_sessions s where s.id = r.session_id and ((s.host_id = $1 and r.user_id = $2) or (s.host_id = $2 and r.user_id = $1))", [this.user, p.user_id]);
    } else await this.q("delete from flacon_blocks where blocker = $1 and blocked = $2", [this.user, p.user_id]);
    return this.me();
  }

  private events(extra: string) {
    return `select e.*, a.username, a.display, a.sharing, e.created_at > p.seen_at as fresh from (
        select 'like' as kind, owner_id, item_id, null as title, user_id, null as body, created_at from flacon_likes where owner_id = $1
        union all select 'comment', owner_id, item_id, null, user_id, body, created_at from flacon_comments where owner_id = $1
        union all select 'going', s.host_id, null, s.title, r.user_id, null, r.created_at from flacon_rsvps r join flacon_sessions s on s.id = r.session_id where s.host_id = $1
        union all select case when s.cancelled then 'cancelled' else 'changed' end, r.user_id, null, s.title, s.host_id, null, s.changed_at from flacon_rsvps r join flacon_sessions s on s.id = r.session_id where r.user_id = $1 and s.changed_at > r.created_at) e
      join flacon_profiles p on p.user_id = e.owner_id join flacon_profiles a on a.user_id = e.user_id
      where e.user_id <> $1 and not a.suspended and not ${BLOCKED("$1", "e.user_id")} and ${extra} order by e.created_at desc limit 100`;
  }
  private async activity(): Promise<Event[]> {
    if (!(await this.mine())) return [];
    const [rows, names] = await Promise.all([
      this.q(this.events("true"), [this.user]),
      this.q("select i->>'id' as id, i->>'name' as name from flacon_cabinets c, jsonb_array_elements(c.data->'items') i where c.user_id = $1", [this.user]),
    ]);
    const name = new Map(names.map((r) => [r.id, r.name as string]));
    await this.q("update flacon_profiles set seen_at = now() where user_id = $1", [this.user]);
    return rows.map((r) => ({ kind: r.kind as Event["kind"], ...who(r), linked: r.sharing === true, item: (r.title as string | null) ?? name.get(r.item_id) ?? "a fragrance", body: r.body as string | null, at: new Date(r.created_at as string).getTime(), fresh: r.fresh === true }));
  }

  /* ---------- the site owner ---------- */
  private onlyAdmin() { if (!this.admin) throw new Refuse(404, "Not found."); }
  private async reports(): Promise<{ reports: Report[]; suspended: string[] }> {
    this.onlyAdmin();
    const [rows, out] = await Promise.all([
      this.q("select r.*, p.username, p.display, p.suspended from flacon_reports r join flacon_profiles p on p.user_id = r.target_id where not r.resolved order by r.created_at limit 200", []),
      this.q("select username from flacon_profiles where suspended order by username", []),
    ]);
    return { reports: rows.map((r) => ({ ...who(r), id: r.id as string, what: r.comment_id ? "comment" as const : r.session_id ? "session" as const : "person" as const, suspended: r.suspended === true, body: r.body as string | null, reason: r.reason as string, at: new Date(r.created_at as string).getTime() })), suspended: out.map((r) => r.username as string) };
  }
  private async resolve(id: string, verdict: "dismiss" | "remove" | "suspend") {
    this.onlyAdmin();
    const r = await this.one("select * from flacon_reports where id = $1", [id]);
    if (!r) throw new Refuse(404, "That report is gone.");
    if (verdict === "suspend" && r.target_id === this.user) throw new Refuse(400, "You cannot suspend yourself.");
    if (verdict !== "dismiss" && r.comment_id) await this.q("delete from flacon_comments where id = $1", [r.comment_id]);
    if (verdict !== "dismiss" && r.session_id) {
      await this.q("delete from flacon_sessions where id = $1", [r.session_id]);
      await this.q("update flacon_reports set resolved = true where session_id = $1", [r.session_id]);
    }
    if (verdict === "remove" && !r.comment_id && !r.session_id) await this.q("update flacon_profiles set display = 'Renamed member' where user_id = $1", [r.target_id]); // an offensive name
    if (verdict === "suspend") await this.q("update flacon_profiles set suspended = true, sharing = false where user_id = $1", [r.target_id]);
    if (verdict !== "dismiss" && r.comment_id) await this.q("update flacon_reports set resolved = true where comment_id = $1", [r.comment_id]);
    await this.q("update flacon_reports set resolved = true where id = $1", [id]);
    return this.reports();
  }
  private async unsuspend(username: string) {
    this.onlyAdmin();
    await this.q("update flacon_profiles set suspended = false where username = $1", [username]);
    return this.reports();
  }
}
