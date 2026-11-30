"use client";
import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import type { Me, Session } from "@/lib/salon";
import { Modal } from "./parts";
import { Gate, Name, ReportDialog, Setup, message } from "./salon";
import { useSalon } from "./salon-store";
import { useFlacon } from "./store";

const LINE = "Meet in a public place and smell things together.";

/** Times are shown as they are at the venue, whatever the reader's own clock says. */
function when(s: Session) {
  const f = (at: number, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(undefined, { timeZone: s.zone, ...o }).format(at);
  return { weekday: f(s.starts, { weekday: "short" }), day: f(s.starts, { day: "numeric" }), month: f(s.starts, { month: "short" }), time: `${f(s.starts, { hour: "numeric", minute: "2-digit" })} to ${f(s.ends, { hour: "numeric", minute: "2-digit", timeZoneName: "short" })}` };
}

export function EventsView() {
  return <Gate title="Events" line={LINE} pitch="Sign in to see upcoming sniff sessions, or host your own.">{(me) => (
    <>
      <div className="pagehead"><h1>Events</h1><p>{LINE}</p></div>
      {!me.profile ? <Setup />
        : me.profile.suspended ? <p className="notice">Your access is suspended for breaking the <Link href="/rules">rules</Link>.</p>
        : !me.profile.adult ? <Adult /> : <List />}
      <p className="muted small foot"><Link href="/rules">Rules and meeting safely</Link></p>
    </>
  )}</Gate>;
}

function Adult() {
  const { ask, setMe } = useSalon();
  const [yes, setYes] = useState(false);
  const [error, setError] = useState("");
  return (
    <form className="narrow" onSubmit={async (e) => { e.preventDefault(); if (!yes) return setError("Tick the box to continue."); try { setMe(await ask<Me>({ do: "adult", adult: true })); } catch (x) { setError(message(x)); } }}>
      <h2>Before you look around</h2>
      <p className="muted">These are real meetings between people who may not know each other. Flacon does not check who anyone is, and does not run or supervise events.</p>
      <ul className="plain"><li>Meet only in public places, and make your own way there and back.</li><li>Tell someone you trust where you are going.</li><li>Keep your contact details to yourself until you choose otherwise.</li><li>Leave if anything feels wrong, then report it.</li></ul>
      <label className="tick"><input type="checkbox" checked={yes} onChange={(e) => { setYes(e.target.checked); setError(""); }} /><span>I am 18 or older and I have read the <Link href="/rules" target="_blank">rules on meeting safely</Link>.</span></label>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="actions"><button className="btn">Continue</button></div>
    </form>
  );
}

function List() {
  const { ask } = useSalon();
  const [mode, setMode] = useState<"upcoming" | "mine">("upcoming");
  const [q, setQ] = useState("");
  const [got, setGot] = useState<{ key: string; list: Session[]; more: boolean; page: number } | null>(null);
  const [error, setError] = useState("");
  const [openId, setOpen] = useState<string | null>(null);
  const [form, setForm] = useState<Session | "new" | null>(null);
  const key = `${mode}/${q}`;
  const load = useCallback((page: number) => ask<{ list: Session[]; more: boolean }>({ do: "sessions", mode, q, page }).then((r) => {
    setGot((g) => ({ key, page, more: r.more, list: page && g?.key === key ? [...g.list, ...r.list.filter((x) => !g.list.some((y) => y.id === x.id))] : r.list })); setError("");
  }, (e) => setError(message(e))), [ask, key, mode, q]);
  useEffect(() => { const t = setTimeout(() => load(0), q ? 300 : 0); return () => clearTimeout(t); }, [load, q]);
  const list = got?.key === key ? got.list : null;
  const put = (s: Session) => setGot((g) => g && { ...g, list: g.list.map((x) => (x.id === s.id ? s : x)) });
  return (
    <>
      <div className="bar">
        <div className="tabs" role="group" aria-label="Events"><button aria-pressed={mode === "upcoming"} onClick={() => setMode("upcoming")}>Upcoming</button><button aria-pressed={mode === "mine"} onClick={() => setMode("mine")}>Going and hosting</button></div>
        <div className="tools"><input type="search" aria-label="Find by place or title" placeholder="City, place or title" maxLength={40} value={q} onChange={(e) => setQ(e.target.value)} /><button className="btn small" onClick={() => setForm("new")}>Host an event</button></div>
      </div>
      {error ? <p className="error" role="alert">{error}</p> : !list ? <p className="muted" role="status">Looking…</p> : !list.length ? <p>{q ? `Nothing found for “${q}”.` : mode === "mine" ? "You are not going to or hosting anything yet." : "No events planned yet. Host the first one."}</p> : (
        <ul className="sessions">{list.map((s) => { const w = when(s); return (
          <li key={s.id}><button onClick={() => setOpen(s.id)}>
            <span className="date"><small>{w.weekday}</small><b>{w.day}</b><small>{w.month}</small></span>
            <span className="what"><b className="cardname">{s.title}</b><span>{w.time}</span><span className="house">{s.place}, {s.area}</span></span>
            <span className="state">{s.cancelled ? <b className="off">Cancelled</b> : <>{s.mine ? <b>You host</b> : s.going ? <b>You are going</b> : s.full ? <b className="off">Full</b> : null}<small className="muted">{s.count}{s.capacity ? ` of ${s.capacity}` : ""} going</small></>}</span>
          </button></li>
        ); })}</ul>
      )}
      {list && got?.more && <div className="actions"><button className="btn ghost" onClick={() => load(got.page + 1)}>Show more</button></div>}
      {openId && <SessionDialog id={openId} onClose={() => setOpen(null)} onChange={put} onEdit={(s) => { setOpen(null); setForm(s); }} />}
      {form && <HostForm old={form === "new" ? null : form} onClose={() => setForm(null)} onDone={(s) => { setForm(null); load(0); setOpen(s.id); }} />}
    </>
  );
}

function SessionDialog({ id, onClose, onChange, onEdit }: { id: string; onClose: () => void; onChange: (s: Session) => void; onEdit: (s: Session) => void }) {
  const { ask } = useSalon();
  const { say } = useFlacon();
  const [s, setS] = useState<Session | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [sure, setSure] = useState(false);
  const [report, setReport] = useState(false);
  useEffect(() => { let on = true; ask<Session>({ do: "session", id }).then((x) => on && setS(x), (e) => on && setError(message(e))); return () => { on = false; }; }, [ask, id]);
  const run = async (f: () => Promise<Session>) => { setBusy(true); setError(""); try { const x = await f(); setS(x); onChange(x); } catch (e) { setError(message(e)); } finally { setBusy(false); } };
  const w = s && when(s);
  const over = s && s.ends < Date.now();
  return (
    <Modal label={s?.title ?? "Event"} onClose={onClose}>
      {!s || !w ? <><h2>Event</h2>{error ? <p className="error" role="alert">{error}</p> : <p className="muted" role="status">Opening…</p>}</> : (
        <>
          <h2>{s.title}</h2>
          {s.cancelled && <p className="notice gap">The host cancelled this event.</p>}
          <dl className="pyramid facts2">
            <div><dt>When</dt><dd>{w.weekday} {w.day} {w.month}, {w.time}{s.changed && !s.cancelled && <small className="muted"> (details changed)</small>}</dd></div>
            <div><dt>Where</dt><dd>{s.place}, {s.area} <a href={`https://www.openstreetmap.org/search?query=${encodeURIComponent(`${s.place}, ${s.area}`)}`} target="_blank" rel="noreferrer noopener">Map</a></dd></div>
            <div><dt>Host</dt><dd><Name {...s.host} linked={s.linked} /></dd></div>
            <div><dt>Going</dt><dd>{s.count}{s.capacity ? ` of ${s.capacity}` : ""}{s.mine && s.names.length > 0 && <ul>{s.names.map((n) => <li key={n.username}><Name {...n} /></li>)}</ul>}</dd></div>
          </dl>
          {s.details && <p className="said gap">{s.details}</p>}
          {!s.mine && <p className="muted small gap">Only the host sees who is going. Others see the number.</p>}
          {error && <p className="error" role="alert">{error}</p>}
          <div className="actions">
            {s.mine ? !s.cancelled && !over && (sure
              ? <><span>Cancel this event for everyone?</span><button className="btn bad small" disabled={busy} onClick={() => run(() => ask<Session>({ do: "cancel", id }))}>Cancel event</button><button className="link" onClick={() => setSure(false)}>Keep it</button></>
              : <><button className="btn ghost" onClick={() => onEdit(s)}>Edit</button><button className="link danger" onClick={() => setSure(true)}>Cancel event</button></>)
              : <>{!over && (s.going ? <button className="btn ghost" disabled={busy} onClick={() => run(() => ask<Session>({ do: "rsvp", id, on: false }))}>I can’t go</button> : !s.cancelled && <button className="btn" disabled={busy || s.full} onClick={() => run(() => ask<Session>({ do: "rsvp", id, on: true }))}>{s.full ? "Full" : "I’m going"}</button>)}<button className="link" onClick={() => setReport(true)}>Report</button></>}
          </div>
        </>
      )}
      {report && <ReportDialog target={{ sessionId: id }} label="this event" onClose={() => setReport(false)} onDone={() => say("Reported. Thank you.")} />}
    </Modal>
  );
}

const pad = (n: number) => String(n).padStart(2, "0");
const local = (at: number) => { const d = new Date(at); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`; };

function HostForm({ old, onClose, onDone }: { old: Session | null; onClose: () => void; onDone: (s: Session) => void }) {
  const { ask } = useSalon();
  const { say } = useFlacon();
  const [f, setF] = useState({ title: old?.title ?? "", place: old?.place ?? "", area: old?.area ?? "", start: old ? local(old.starts) : "", hours: String(old ? (old.ends - old.starts) / 3_600_000 : 2), capacity: old?.capacity ? String(old.capacity) : "", details: old?.details ?? "" });
  const [pub, setPub] = useState(!!old);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => { setF({ ...f, [k]: e.target.value }); setError(""); };
  async function submit(e: FormEvent) {
    e.preventDefault();
    const starts = new Date(f.start).getTime();
    if (!f.title.trim() || !f.place.trim() || !f.area.trim()) return setError("Add a title, a place and a city.");
    if (!Number.isFinite(starts)) return setError("Choose a date and time.");
    if (!pub) return setError("Events can only be held in public places.");
    const capacity = f.capacity.trim() ? Number(f.capacity) : null;
    if (capacity !== null && !(Number.isInteger(capacity) && capacity >= 1 && capacity <= 200)) return setError("The limit can be 1 to 200 people.");
    setBusy(true);
    try {
      const s = await ask<Session>({ do: "host", ...(old ? { id: old.id } : {}), title: f.title, place: f.place, area: f.area, details: f.details, starts, hours: Number(f.hours), zone, capacity, publicPlace: true });
      say(old ? "Event updated." : "Your event is posted.");
      onDone(s);
    } catch (x) { setError(message(x)); setBusy(false); }
  }
  return (
    <Modal label={old ? "Edit event" : "Host an event"} onClose={onClose}>
      <form onSubmit={submit}>
        <h2>{old ? "Edit event" : "Host an event"}</h2>
        <label className="field"><span>Title</span><input data-focus maxLength={80} value={f.title} onChange={set("title")} placeholder="Saturday niche sampling" /></label>
        <label className="field"><span>Public place</span><input maxLength={120} value={f.place} onChange={set("place")} placeholder="Name of the café, shop, mall or park" /></label>
        <label className="field"><span>City or district</span><input maxLength={80} value={f.area} onChange={set("area")} /></label>
        <div className="two">
          <label className="field"><span>Date and time</span><input type="datetime-local" value={f.start} min={local(Date.now() + 30 * 60_000)} onChange={set("start")} /></label>
          <label className="field"><span>Length</span><select value={f.hours} onChange={set("hours")}>{[1, 1.5, 2, 3, 4, 5, 6, 8].map((h) => <option key={h} value={h}>{h} {h === 1 ? "hour" : "hours"}</option>)}</select></label>
          <label className="field"><span>Most people (optional)</span><input inputMode="numeric" maxLength={3} value={f.capacity} onChange={set("capacity")} /></label>
        </div>
        <p className="muted small gap">Times are in {zone.replace(/_/g, " ")}, so enter the time where you are.</p>
        <label className="field"><span>Details (optional)</span><textarea rows={3} maxLength={600} value={f.details} onChange={set("details")} placeholder="What to bring, how to find the group" /></label>
        <label className="tick"><input type="checkbox" checked={pub} onChange={(e) => { setPub(e.target.checked); setError(""); }} /><span>This is a public place, not a home, and I have left out phone numbers and private addresses.</span></label>
        <p className="muted small">Anyone who is signed in and has confirmed they are 18 can see this, with your name and handle.</p>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="actions"><button className="btn" disabled={busy}>{busy ? "Saving…" : old ? "Save changes" : "Post event"}</button><button type="button" className="link" onClick={onClose}>Cancel</button></div>
      </form>
    </Modal>
  );
}
