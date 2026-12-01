"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { nameProblem, suggestHandle, usernameProblem, type Comment, type Event, type Me, type Member, type Report, type Shared, type SharedItem, type Thread, type Who } from "@/lib/salon";
import { MOODS, MOOD_KEYS, moodsOf, type Mood } from "@/lib/scent";
import { scentKey } from "@/lib/text";
import { GoogleButton } from "./account";
import { Accords, Bottle, Dupe, Modal } from "./parts";
import { Toast } from "./dialogs";
import { useSalon } from "./salon-store";
import { useFlacon } from "./store";

export const message = (e: unknown) => (e as Error).message;
function ago(at: number) {
  const m = Math.max(0, Math.round((Date.now() - at) / 60_000));
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  if (m < 1440) return `${Math.floor(m / 60)} h ago`;
  if (m < 10_080) return `${Math.floor(m / 1440)} d ago`;
  return new Date(at).toLocaleDateString();
}
const count = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;
/** Names can repeat, so the handle always travels with them. */
export const Name = ({ username, display, linked = false }: Who & { linked?: boolean }) => <span className="who2">{linked ? <Link href={`/u/${username}`}><bdi>{display}</bdi></Link> : <b><bdi>{display}</bdi></b>} <small className="muted">@{username}</small></span>;
const Heart = () => <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><path d="M10 17.2C4.6 13.4 2 10.6 2 7.3A4.2 4.2 0 0 1 6.2 3C7.8 3 9.2 3.9 10 5.2 10.8 3.9 12.2 3 13.8 3A4.2 4.2 0 0 1 18 7.3c0 3.3-2.6 6.1-8 9.9Z" /></svg>;

/** Signed out, switched off, still loading: one place decides. */
export function Gate({ title, line, pitch, children }: { title: string; line: string; pitch?: string; children: (me: Me) => React.ReactNode }) {
  const { account } = useFlacon();
  const { me, failed, refresh } = useSalon();
  if (me) return children(me);
  return (
    <>
      <div className="pagehead"><h1>{title}</h1><p>{line}</p></div>
      {account.user ? (failed ? <div className="empty"><p>Collections could not be reached.</p><button className="btn" onClick={refresh}>Try again</button></div> : <p className="muted" role="status">Opening…</p>)
        : account.available ? <div className="empty"><p>{pitch ?? "Sign in to see collections other people have chosen to share. Yours stays private unless you share it."}</p><GoogleButton /></div>
        : <p>This needs accounts, which are not available here.</p>}
    </>
  );
}

const LINE = "See what other people own and love.";
export function SalonView() {
  const [tab, setTab] = useState<"people" | "activity" | "sharing">("people");
  return (
    <Gate title="Collections" line={LINE}>{(me) => (
      <>
        <div className="pagehead"><h1>Collections</h1><p>{LINE}</p></div>
        {me.profile?.suspended && <p className="notice">Your access to Collections and Events is suspended for breaking the <Link href="/rules">rules</Link>. Your own list still works.</p>}
        <div className="bar"><div className="tabs" role="group" aria-label="Collections">
          <button aria-pressed={tab === "people"} onClick={() => setTab("people")}>People</button>
          <button aria-pressed={tab === "activity"} onClick={() => setTab("activity")}>Activity{me.unread > 0 && <small>{me.unread} new</small>}</button>
          <button aria-pressed={tab === "sharing"} onClick={() => setTab("sharing")}>My sharing</button>
        </div></div>
        {tab === "people" ? <People /> : !me.profile ? <Setup /> : tab === "activity" ? <Activity /> : <Sharing me={me} />}
        <p className="muted small foot"><Link href="/rules">Community rules</Link> {me.admin && <Link href="/moderation">Moderation</Link>}</p>
      </>
    )}</Gate>
  );
}

function People() {
  const { ask } = useSalon();
  const [q, setQ] = useState("");
  const [got, setGot] = useState<{ q: string; members: Member[]; more: boolean; page: number } | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let on = true;
    const t = setTimeout(() => ask<{ members: Member[]; more: boolean }>({ do: "browse", q, page: 0 }).then((r) => { if (on) { setGot({ q, page: 0, ...r }); setError(""); } }, (e) => on && setError(message(e))), q ? 300 : 0);
    return () => { on = false; clearTimeout(t); };
  }, [ask, q]);
  async function more() {
    if (!got) return;
    setBusy(true);
    try {
      const r = await ask<{ members: Member[]; more: boolean }>({ do: "browse", q: got.q, page: got.page + 1 });
      const seen = new Set(got.members.map((m) => m.username));
      setGot({ ...got, page: got.page + 1, more: r.more, members: [...got.members, ...r.members.filter((m) => !seen.has(m.username))] });
    } catch (e) { setError(message(e)); } finally { setBusy(false); }
  }
  return (
    <>
      <div className="tools"><input type="search" aria-label="Find a person" placeholder="Find a name or @handle" value={q} maxLength={40} onChange={(e) => setQ(e.target.value)} /></div>
      {error ? <p className="error" role="alert">{error}</p> : !got ? <p className="muted" role="status">Looking…</p> : !got.members.length
        ? <p>{got.q ? `Nobody sharing matches “${got.q}”.` : "Nobody else is sharing yet. Share yours to be the first."}</p>
        : (
          <ul className="people">
            {got.members.map((m) => (
              <li key={m.username}><Link href={`/u/${m.username}`}>
                <span className="trio">{m.covers.map((c, n) => <span className="frame" key={n}><Bottle scent={c} /></span>)}{!m.covers.length && <span className="frame" />}</span>
                <b className="cardname"><bdi>{m.display}</bdi></b><span className="house">@{m.username} · {count(m.count, "fragrance")}</span>
              </Link></li>
            ))}
          </ul>
        )}
      {got?.more && <div className="actions"><button className="btn ghost" disabled={busy} onClick={more}>{busy ? "Loading…" : "Show more"}</button></div>}
    </>
  );
}

export function Setup() {
  const { ask, setMe } = useSalon();
  const [display, setDisplay] = useState("");
  const [own, setOwn] = useState<string | null>(null); // null until they edit the suggestion
  const [seed, setSeed] = useState(() => Math.floor(Math.random() * 9000));
  const [adult, setAdult] = useState(false);
  const [rules, setRules] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const handle = own ?? (display.trim() ? suggestHandle(display, seed) : "");
  async function submit(e: FormEvent) {
    e.preventDefault();
    const bad = nameProblem(display) ?? usernameProblem(handle);
    if (bad) return setError(bad);
    if (!adult || !rules) return setError("Tick both boxes to take part.");
    setBusy(true);
    try { setMe(await ask<Me>({ do: "setup", display, username: handle, adult: true, rules: true })); }
    catch (x) { setError(message(x)); setBusy(false); if (own === null) setSeed(Math.floor(Math.random() * 9000)); }
  }
  return (
    <form className="narrow" onSubmit={submit}>
      <h2>Choose your name</h2>
      <p className="muted">This is what people see when you share, comment or join an event. Your email is never shown. Choosing a name does not share anything.</p>
      <label className="field"><span>Name</span><input value={display} maxLength={30} autoComplete="off" onChange={(e) => { setDisplay(e.target.value); setError(""); }} /></label>
      <p className="muted small">Anything you like. Others can have the same one, and you can change it anytime.</p>
      <label className="field"><span>Handle</span><span className="at"><i aria-hidden="true">@</i><input value={handle} maxLength={20} autoComplete="off" autoCapitalize="none" spellCheck={false} onChange={(e) => { setOwn(e.target.value.toLowerCase().replace(/^@/, "")); setError(""); }} /></span></label>
      <p className="muted small">Yours alone, so people can tell you apart. It cannot be changed later.</p>
      <label className="tick"><input type="checkbox" checked={adult} onChange={(e) => setAdult(e.target.checked)} /><span>I am 13 or older, or the age my country requires.</span></label>
      <label className="tick"><input type="checkbox" checked={rules} onChange={(e) => setRules(e.target.checked)} /><span>I agree to the <Link href="/rules" target="_blank">Community rules</Link>.</span></label>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="actions"><button className="btn" disabled={busy}>{busy ? "Saving…" : "Use this name"}</button></div>
    </form>
  );
}

function Rename({ now }: { now: string }) {
  const { ask, setMe } = useSalon();
  const { say } = useFlacon();
  const [v, setV] = useState<string | null>(null);
  const [error, setError] = useState("");
  if (v === null) return <button className="link" onClick={() => setV(now)}>Change name</button>;
  return (
    <form onSubmit={async (e) => { e.preventDefault(); const bad = nameProblem(v); if (bad) return setError(bad); try { setMe(await ask<Me>({ do: "settings", display: v })); setV(null); say("Name changed."); } catch (x) { setError(message(x)); } }}>
      <label className="field"><span>Name</span><input autoFocus value={v} maxLength={30} onChange={(e) => { setV(e.target.value); setError(""); }} /></label>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="actions"><button className="btn small">Save name</button><button type="button" className="link" onClick={() => setV(null)}>Cancel</button></div>
    </form>
  );
}

function Switch({ label, sub, on, busy, set }: { label: string; sub: string; on: boolean; busy: boolean; set: (v: boolean) => void }) {
  return <label className="switch"><span><b>{label}</b><small>{sub}</small></span><input type="checkbox" role="switch" checked={on} disabled={busy} onChange={(e) => set(e.target.checked)} /></label>;
}

function Sharing({ me }: { me: Me }) {
  const { ask, setMe } = useSalon();
  const { items, say } = useFlacon();
  const [busy, setBusy] = useState(false);
  const p = me.profile!;
  const run = async (a: Parameters<typeof ask>[0], done?: string) => { setBusy(true); try { setMe(await ask<Me>(a)); if (done) say(done); } catch (e) { say(message(e)); } finally { setBusy(false); } };
  const shown = items.filter((i) => i.shelf === "cabinet" || p.showWishlist);
  return (
    <div className="narrow">
      <p className="big"><Name {...p} /></p>
      <Rename now={p.display} />
      <p>{p.sharing ? "Signed-in people can see your collection." : "Your collection is private."} <Link href={`/u/${p.username}`}>See it as others would</Link></p>
      <Switch label="Share my collection" sub="Anyone signed in can see the fragrances you own, with their categories and notes." on={p.sharing} busy={busy} set={(v) => run({ do: "settings", sharing: v }, v ? "Your collection is shared." : "Your collection is private.")} />
      <Switch label="Include my wishlist" sub="Your Coveted list, when sharing is on." on={p.showWishlist} busy={busy} set={(v) => run({ do: "settings", showWishlist: v })} />
      <Switch label="Include my ratings" sub="How many drops you gave each one, when sharing is on." on={p.showRatings} busy={busy} set={(v) => run({ do: "settings", showRatings: v })} />
      <p className="muted small">Your Google name, email, taste answers, uploaded photos and pasted photo links are never shown.</p>
      <h2 className="sub">Choose fragrances</h2>
      {shown.length ? <ul className="picks">{shown.map((i) => (
        <li key={i.id}><label className="tick"><input type="checkbox" disabled={busy} checked={!me.hidden.includes(i.id)} onChange={(e) => run({ do: "hide", itemId: i.id, on: !e.target.checked })} /><span>{i.name} <small className="muted">{i.house}</small></span></label></li>
      ))}</ul> : <p className="muted">Nothing in your list yet.</p>}
      {me.blocked.length > 0 && <><h2 className="sub">Blocked people</h2><ul className="picks">{me.blocked.map((u) => <li key={u.username}><Name {...u} /> <button className="link" disabled={busy} onClick={() => run({ do: "block", username: u.username, on: false })}>Unblock</button></li>)}</ul></>}
    </div>
  );
}

function Activity() {
  const { ask, refresh } = useSalon();
  const [got, setGot] = useState<Event[] | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let on = true;
    ask<Event[]>({ do: "activity" }).then((r) => { if (on) { setGot(r); refresh(); } }, (e) => on && setError(message(e)));
    return () => { on = false; };
  }, [ask, refresh]);
  if (error) return <p className="error" role="alert">{error}</p>;
  if (!got) return <p className="muted" role="status">Looking…</p>;
  if (!got.length) return <p>No likes or comments yet.</p>;
  return <ul className="events">{got.map((e, n) => <li key={n} data-fresh={e.fresh || undefined}><p><Name {...e} /> {{ like: "liked", comment: "commented on", going: "is going to", changed: "changed the details of", cancelled: "cancelled" }[e.kind]} <b>{e.item}</b> <small className="muted">{ago(e.at)}</small></p>{e.body && <p className="said">{e.body}</p>}</li>)}</ul>;
}

export function CollectionView() {
  const username = String(useParams().username ?? "").toLowerCase();
  return <Gate title={`@${username.slice(0, 20)}`} line="A shared collection.">{(me) => <Collection key={username} me={me} username={username} />}</Gate>;
}

function Collection({ me, username }: { me: Me; username: string }) {
  const { ask, setMe } = useSalon();
  const { say, account } = useFlacon();
  const [got, setGot] = useState<Shared | null>(null);
  const [error, setError] = useState("");
  const [mood, setMood] = useState<Mood | null>(null);
  const [openId, setOpen] = useState<string | null>(null);
  const [report, setReport] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const load = useCallback(() => ask<Shared>({ do: "view", username }).then((s) => { setGot(s); setError(""); }, (e) => { setGot(null); setError(message(e)); }), [ask, username]);
  useEffect(() => { load(); }, [load]);
  const put = (id: string, t: Thread) => setGot((s) => s && { ...s, items: s.items.map((i) => (i.id === id ? { ...i, likes: t.likes, liked: t.liked, comments: t.comments.length } : i)) });
  async function like(i: SharedItem) { try { put(i.id, await ask<Thread>({ do: "like", username, itemId: i.id, on: !i.liked })); } catch (e) { say(message(e)); } }

  if (error) return <><div className="pagehead"><h1>Not shared</h1><p>{error}</p></div><Link className="btn" href="/collections">Back to Collections</Link></>;
  if (!got) return <><div className="pagehead"><h1>@{username}</h1></div><p className="muted" role="status">Opening…</p></>;
  const has = (m: Mood) => got.items.some((i) => moodsOf(i).includes(m));
  const shown = got.items.filter((i) => !mood || moodsOf(i).includes(mood));
  const open = got.items.find((i) => i.id === openId);
  return (
    <>
      <div className="pagehead"><h1><bdi>{got.display}</bdi></h1><p className="handle">@{got.username}</p>{got.mine && account.user && <p>{account.user.email} <small>(only you can see this)</small></p>}<p>{count(got.items.filter((i) => i.shelf === "cabinet").length, "fragrance")}</p></div>
      {got.mine && <p className="notice">{got.sharing ? "This is what others see." : "This is a preview. Only you can see it, because sharing is off."} <Link href="/collections">Change this in Collections</Link></p>}
      {!got.items.length ? <p>Nothing here yet.</p> : (
        <>
          <div className="bar"><div className="tabs" role="group" aria-label="Filter by mood"><button aria-pressed={!mood} onClick={() => setMood(null)}>All<small>{got.items.length}</small></button>{MOOD_KEYS.filter(has).map((m) => <button key={m} aria-pressed={mood === m} onClick={() => setMood(mood === m ? null : m)}>{MOODS[m].label}<small>{MOODS[m].gloss}</small></button>)}</div></div>
          {(["cabinet", "coveted"] as const).map((shelf) => { const list = shown.filter((i) => i.shelf === shelf); return list.length > 0 && (
            <section key={shelf}>{shelf === "coveted" && <h2 className="rowtitle">Coveted</h2>}<ul className="grid">
              {list.map((i) => (
                <li className="card" key={i.id}>
                  <button className="cardmain" onClick={() => setOpen(i.id)}><span className="frame"><Bottle scent={i} /></span><span className="cap"><b className="cardname">{i.name}</b><span className="house">{i.house}</span><Dupe scent={i} /><span className="filed">{moodsOf(i).slice(0, 3).map((m) => MOODS[m].label).join(", ")}</span></span></button>
                  <div className="social">
                    {got.mine || !me.profile ? <span className="stat"><Heart />{i.likes}</span> : <button className="heart" aria-pressed={i.liked} aria-label={`Like ${i.name}, ${i.likes} so far`} onClick={() => like(i)}><Heart />{i.likes}</button>}
                    <button className="link" onClick={() => setOpen(i.id)}>{i.comments ? count(i.comments, "comment") : "Comment"}</button>
                  </div>
                </li>
              ))}
            </ul></section>); })}
        </>
      )}
      {!got.mine && <div className="actions"><button className="link" onClick={() => setReport(true)}>Report @{got.username}</button><button className="link danger" onClick={() => setConfirm(true)}>Block</button></div>}
      {open && <SharedDialog me={me} owner={got} item={open} onClose={() => setOpen(null)} onThread={(t) => put(open.id, t)} />}
      {report && <ReportDialog target={{ username: got.username }} label={`@${got.username}`} onClose={() => setReport(false)} />}
      {confirm && (
        <Modal label="Block" onClose={() => setConfirm(false)}>
          <h2>Block @{got.username}?</h2>
          <p>You will not see each other’s collections or comments, and what they left on yours is removed. They are not told.</p>
          <div className="actions"><button className="btn bad" onClick={async () => { try { setMe(await ask<Me>({ do: "block", username, on: true })); say(`@${username} is blocked.`); setConfirm(false); load(); } catch (e) { say(message(e)); } }}>Block</button><button className="link" data-focus onClick={() => setConfirm(false)}>Cancel</button></div>
        </Modal>
      )}
    </>
  );
}

function SharedDialog({ me, owner, item, onClose, onThread }: { me: Me; owner: Shared; item: SharedItem; onClose: () => void; onThread: (t: Thread) => void }) {
  const { ask } = useSalon();
  const { items, add, say } = useFlacon();
  const [t, setT] = useState<Thread | null>(null);
  const [error, setError] = useState("");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [report, setReport] = useState<Comment | null>(null);
  const at = { username: owner.username, itemId: item.id };
  const key = `${owner.username}/${item.id}`;
  useEffect(() => {
    let on = true;
    ask<Thread>({ do: "thread", username: owner.username, itemId: item.id }).then((x) => on && setT(x), (e) => on && setError(message(e)));
    return () => { on = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ask, key]);
  const got = (x: Thread) => { setT(x); onThread(x); };
  const run = async (f: () => Promise<Thread>) => { setBusy(true); setError(""); try { got(await f()); return true; } catch (e) { setError(message(e)); return false; } finally { setBusy(false); } };
  async function send(e: FormEvent) { e.preventDefault(); if (await run(() => ask<Thread>({ do: "comment", ...at, body: text }))) setText(""); }
  const held = items.find((i) => scentKey(i) === scentKey(item));
  const keep = (shelf: "cabinet" | "coveted") => {
    const { likes: _l, liked: _k, comments: _c, rating: _r, shelf: _s, moods, ...f } = item;
    // A copy is its own record: a hand-entered id belongs to whoever entered it.
    add(held ?? { ...f, id: f.id.startsWith("own-") ? `own-${crypto.randomUUID()}` : f.id, hint: f.hint ?? moods }, shelf);
  };
  const can = me.profile && !me.profile.suspended;
  const tiers = ([["top", "Opening"], ["heart", "Heart"], ["base", "Drydown"]] as const).filter(([k]) => item.notes[k].length);
  return (
    <Modal label={item.name} onClose={onClose} wide>
      <div className="detail">
        <div className="stage"><div className="frame"><Bottle scent={item} eager /></div></div>
        <div className="facts">
          <h2>{item.name}</h2>
          <p className="house">{item.house}</p>
          <Dupe scent={item} />
          <p className="muted">{[moodsOf(item).map((m) => MOODS[m].label).join(", "), item.rating ? `@${owner.username} gives it ${item.rating} of 5` : ""].filter(Boolean).join(" / ")}</p>
          <div className="social">
            {owner.mine || !can ? <span className="stat"><Heart />{count(t?.likes ?? item.likes, "like")}</span> : <button className="heart" disabled={busy || !t} aria-pressed={t?.liked ?? false} onClick={() => run(() => ask<Thread>({ do: "like", ...at, on: !t!.liked }))}><Heart />{count(t?.likes ?? item.likes, "like")}</button>}
            {!owner.mine && (held ? <span className="muted">{held.shelf === "cabinet" ? "You own this" : "On your Coveted list"}</span> : <><button className="btn small ghost" onClick={() => keep("coveted")}>I want it</button><button className="link" onClick={() => keep("cabinet")}>I own it</button></>)}
          </div>
          {tiers.length > 0 && <><h3>Notes</h3><dl className="pyramid">{tiers.map(([k, label]) => <div key={k}><dt>{label}</dt><dd>{item.notes[k].join(", ")}</dd></div>)}</dl><h3>Character</h3><Accords notes={item.notes} /></>}

          <h3>Comments</h3>
          {!t ? !error && <p className="muted" role="status">Loading…</p> : t.comments.length ? (
            <ul className="comments">{t.comments.map((c) => (
              <li key={c.id}>
                <p><Name {...c} /> <small className="muted">{ago(c.at)}</small></p>
                <p className="said">{c.body}</p>
                <p className="acts">{c.canRemove && <button className="link" disabled={busy} onClick={() => run(async () => { await ask({ do: "uncomment", id: c.id }); return { ...t, comments: t.comments.filter((x) => x.id !== c.id) }; })}>Delete</button>}{!c.mine && <button className="link" onClick={() => setReport(c)}>Report</button>}</p>
              </li>
            ))}</ul>
          ) : <p className="muted">None yet.</p>}
          {can ? (
            <form onSubmit={send}>
              <label className="field"><span>Add a comment</span><textarea rows={2} value={text} maxLength={500} onChange={(e) => setText(e.target.value)} /></label>
              {error && <p className="error" role="alert">{error}</p>}
              {owner.sharing || !owner.mine ? <div className="actions"><button className="btn small" disabled={busy || !text.trim()}>Post comment</button><span className="muted small">{500 - text.length} left</span></div> : <p className="muted small">Turn on sharing to comment.</p>}
            </form>
          ) : <>{error && <p className="error" role="alert">{error}</p>}<p className="muted">{me.profile ? "Your access to Collections and Events is suspended." : <>To like or comment, <Link href="/collections" onClick={onClose}>choose a name</Link> under My sharing.</>}</p></>}
          {item.photo?.credit && <p className="muted small">Photo: {item.photo.href ? <a href={item.photo.href} target="_blank" rel="noreferrer">{item.photo.credit}</a> : item.photo.credit}</p>}
        </div>
      </div>
      {report && <ReportDialog target={{ commentId: report.id }} label={`@${report.username}’s comment`} onClose={() => setReport(null)} onDone={() => say("Reported. Thank you.")} />}
      <Toast />
    </Modal>
  );
}

export function ReportDialog({ target, label, onClose, onDone }: { target: { commentId?: string; sessionId?: string; username?: string }; label: string; onClose: () => void; onDone?: () => void }) {
  const { ask } = useSalon();
  const { say } = useFlacon();
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <Modal label={`Report ${label}`} onClose={onClose}>
      <form onSubmit={async (e) => { e.preventDefault(); setBusy(true); try { await ask({ do: "report", ...target, reason }); onClose(); if (onDone) onDone(); else say("Reported. Thank you."); } catch (x) { setError(message(x)); setBusy(false); } }}>
        <h2>Report {label}</h2>
        <p className="muted">The site owner reads reports. The other person is not told who reported them.</p>
        <label className="field"><span>What is wrong?</span><textarea data-focus rows={3} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} /></label>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="actions"><button className="btn" disabled={busy || !reason.trim()}>Send report</button><button type="button" className="link" onClick={onClose}>Cancel</button></div>
      </form>
    </Modal>
  );
}

export function ModerationView() {
  return <Gate title="Moderation" line="Reports from Collections and Events.">{(me) => (me.admin ? <Moderation /> : <div className="pagehead"><h1>Not found</h1><p><Link href="/">Back to Flacon</Link></p></div>)}</Gate>;
}
function Moderation() {
  const { ask } = useSalon();
  const [got, setGot] = useState<{ reports: Report[]; suspended: string[] } | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const run = useCallback(async (a: Parameters<typeof ask>[0]) => { setBusy(true); try { setGot(await ask(a)); setError(""); } catch (e) { setError(message(e)); } finally { setBusy(false); } }, [ask]);
  useEffect(() => { run({ do: "reports" }); }, [run]);
  return (
    <>
      <div className="pagehead"><h1>Moderation</h1><p>Reports from Collections and Events, oldest first.</p></div>
      {error && <p className="error" role="alert">{error}</p>}
      {got && (got.reports.length ? <ul className="events">{got.reports.map((r) => (
        <li key={r.id}>
          <p><Name {...r} /> {{ comment: "wrote", session: "posted this event", person: "was reported" }[r.what]} <small className="muted">{ago(r.at)}</small></p>
          {r.body && <p className="said">{r.body}</p>}
          <p className="muted">Reason given: {r.reason}</p>
          {r.what === "person" && <p><Link href={`/u/${r.username}`}>Open their collection</Link></p>}
          <div className="actions">
            <button className="btn small ghost" disabled={busy} onClick={() => run({ do: "resolve", reportId: r.id, verdict: "dismiss" })}>Dismiss</button>
            {<button className="btn small" disabled={busy} onClick={() => run({ do: "resolve", reportId: r.id, verdict: "remove" })}>{r.what === "person" ? "Reset their name" : `Remove ${r.what === "session" ? "event" : "comment"}`}</button>}
            <button className="link danger" disabled={busy} onClick={() => run({ do: "resolve", reportId: r.id, verdict: "suspend" })}>Suspend @{r.username}</button>
          </div>
        </li>
      ))}</ul> : <p>No reports waiting.</p>)}
      {got && got.suspended.length > 0 && <><h2 className="sub">Suspended</h2><ul className="picks">{got.suspended.map((u) => <li key={u}><b>@{u}</b> <button className="link" disabled={busy} onClick={() => run({ do: "unsuspend", username: u })}>Lift suspension</button></li>)}</ul></>}
    </>
  );
}
