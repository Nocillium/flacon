"use client";
import { useEffect, useState, type FormEvent } from "react";
import { scentKey } from "@/lib/text";
import { MOODS, MOOD_KEYS, classify, moodsOf, type Mood } from "@/lib/scent";
import type { Fragrance, Item, Notes, Photo } from "@/lib/types";
import { dupeOf, knownDupes, knownOriginal } from "@/lib/dupes";
import { Accords, Bottle, Dupe, Modal, NO_NOTES, getRecord, shrink, useRecord } from "./parts";
import { useFlacon } from "./store";
import { WearToday } from "./diary";

type Hit = { ref: string; name: string; house: string };
const split = (s: string) => s.split(/[,\n]/).map((x) => x.trim().slice(0, 60)).filter(Boolean).slice(0, 30);

export function Toast() {
  const { toast, dismiss } = useFlacon();
  return (
    <div className="toastwrap" role="status">
      {toast && (
        <div className="toast" key={toast.id}>
          <span>{toast.text}</span>
          {toast.undo && <button onClick={() => { toast.undo!(); dismiss(); }}>Undo</button>}
        </div>
      )}
    </div>
  );
}

/** A search result. Its photo and notes load on their own, so the list appears at once. */
function LiveResult({ hit }: { hit: Hit }) {
  const rec = useRecord(hit.ref);
  return <ResultCard hit={hit} full={typeof rec === "string" ? null : rec} pending={rec === "loading"} load={() => getRecord(hit.ref)} />;
}
function ResultCard({ hit, full, pending = false, load }: { hit: { name: string; house: string }; full: Fragrance | null; pending?: boolean; load: () => Promise<Fragrance> }) {
  const { items, add, say } = useFlacon();
  const [busy, setBusy] = useState(false);
  const held = items.find((i) => scentKey(i) === scentKey(hit));
  async function take(shelf: Item["shelf"]) {
    if (held) return add(held, shelf);
    setBusy(true);
    try { add(await load(), shelf); } catch (e) { say((e as Error).message); } finally { setBusy(false); }
  }
  return (
    <li className="card">
      <div className="frame"><Bottle scent={full ?? { ...hit, notes: NO_NOTES, photo: null }} pending={pending} /></div>
      <div className="cap">
        <b className="cardname">{hit.name}</b>
        <span className="house">{hit.house}</span>
        <Dupe scent={hit} />
        <span className="filed">{full ? (moodsOf(full).slice(0, 3).map((m) => MOODS[m].label).join(", ") || "Add notes to file it") : " "}</span>
      </div>
      <div className="pair">
        <button className="btn small" disabled={held?.shelf === "cabinet" || busy} onClick={() => take("cabinet")} aria-label={`Add ${hit.name} to Cabinet`}>{held?.shelf === "cabinet" ? "Owned" : busy ? "Adding…" : "I own it"}</button>
        <button className="btn small ghost" disabled={!!held || busy} onClick={() => take("coveted")} aria-label={`Add ${hit.name} to Coveted`}>{held?.shelf === "coveted" ? "Coveted" : "I want it"}</button>
      </div>
    </li>
  );
}

type Found = { q: string; hits: Hit[]; next: string | null; error?: string };
export function AddDialog({ onClose }: { onClose: () => void }) {
  const [q, setQ] = useState("");
  const [found, setFound] = useState<Found | null>(null);
  const [more, setMore] = useState(false);
  const [manual, setManual] = useState(false);
  const [wide, setWide] = useState<{ q: string; list: Fragrance[] | "loading" | "failed" } | null>(null);
  const term = q.trim();

  async function ask(term: string, cursor?: string, signal?: AbortSignal) {
    const res = await fetch(`/api/search?${new URLSearchParams({ q: term, ...(cursor ? { cursor } : {}) })}`, { signal });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(body.error ?? "The search did not go through. Try again.");
    return body as { hits: Hit[]; next: string | null };
  }
  useEffect(() => {
    if (term.length < 2) return;
    const ctl = new AbortController();
    const t = setTimeout(() => {
      ask(term, undefined, ctl.signal).then((r) => setFound({ q: term, ...r }), (e: Error) => { if (e.name !== "AbortError") setFound({ q: term, hits: [], next: null, error: e.message }); });
    }, 400);
    return () => { clearTimeout(t); ctl.abort(); };
  }, [term]);

  async function loadMore() {
    if (!found?.next) return;
    setMore(true);
    try {
      const r = await ask(found.q, found.next);
      setFound((f) => {
        if (f?.q !== found.q) return f;
        const have = new Set(f.hits.map((h) => h.ref));
        return { ...f, hits: [...f.hits, ...r.hits.filter((h) => !have.has(h.ref))], next: r.next };
      });
    } catch (e) { setFound((f) => f && { ...f, error: (e as Error).message }); } finally { setMore(false); }
  }

  async function widen(q: string) {
    if (q.length < 2 || (wide?.q === q && wide.list !== "failed")) return;
    setWide({ q, list: "loading" });
    const list: Fragrance[] | "failed" = await fetch(`/api/search?${new URLSearchParams({ q, wider: "1" })}`).then(async (r) => { if (!r.ok) throw 0; return (await r.json()).fragrances; }).catch(() => "failed");
    setWide((w) => (w?.q === q ? { q, list } : w));
  }
  // No match at all: try the other sources once, after the typing has clearly stopped.
  const none = found?.q === term && !found.error && !found.hits.length;
  useEffect(() => {
    if (!none) return;
    const t = setTimeout(() => widen(term), 1200);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [none, term]);
  const wider = wide?.q === term ? wide.list : null;

  const waiting = term.length >= 2 && found?.q !== term;
  const shown = term.length >= 2 ? found : null;
  return (
    <Modal label="Find a fragrance" onClose={onClose} full>
      {manual ? <div className="narrow"><ManualForm name={term} onDone={onClose} onBack={() => setManual(false)} /></div> : (
        <>
          <label className="bigsearch">
            <span>Find a fragrance</span>
            <input data-focus type="search" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") widen(term); }} placeholder="Name or house" maxLength={80} />
          </label>
          <p className="muted status" role="status">{waiting ? "Searching…" : shown?.error ?? (shown && !shown.hits.length && (wider === null || wider === "loading") ? "Looking in other sources…" : shown && !shown.hits.length && !(Array.isArray(wider) && wider.length) ? `Nothing found for “${shown.q}”. Try fewer words, or check the spelling.` : "")}</p>
          {shown && shown.hits.length > 0 && <ul className={waiting ? "grid stale" : "grid"}>{shown.hits.map((h) => <LiveResult key={h.ref} hit={h} />)}</ul>}
          {Array.isArray(wider) && wider.length > 0 && <><h2 className="rowtitle moreof">From other sources</h2><ul className="grid">{wider.filter((f) => !shown?.hits.some((h) => scentKey(h) === scentKey(f))).map((f) => <ResultCard key={f.id} hit={f} full={f} load={async () => f} />)}</ul></>}
          {shown && shown.hits.length > 0 && wider === "loading" && <p className="muted status" role="status">Looking in other sources…</p>}
          {wider === "failed" && <p className="muted status" role="status">The other sources did not answer. Try again in a minute.</p>}
          <div className="actions">
            {shown?.next && !waiting && <button className="btn ghost" disabled={more} onClick={loadMore}>{more ? "Loading…" : "Show more"}</button>}
            {shown && shown.hits.length > 0 && !waiting && (wider === null || wider === "failed") && <button className="btn ghost" onClick={() => widen(term)}>Search other sources</button>}
            <button className="link" onClick={() => setManual(true)}>Can’t find it? Enter it by hand</button>
          </div>
        </>
      )}
      <Toast />
    </Modal>
  );
}

function ManualForm({ name: initial, onDone, onBack }: { name: string; onDone: () => void; onBack: () => void }) {
  const { add } = useFlacon();
  const [name, setName] = useState(initial);
  const [house, setHouse] = useState("");
  const [notes, setNotes] = useState("");
  const [photo, setPhoto] = useState<string | null>(null);
  const [dupe, setDupe] = useState("");
  const [error, setError] = useState("");
  const parsed: Notes = { top: [], heart: split(notes), base: [] };
  const moods = classify(parsed).moods;

  function submit(e: FormEvent, shelf: Item["shelf"]) {
    e.preventDefault();
    if (!name.trim()) return setError("Give the fragrance a name.");
    add({
      id: `own-${crypto.randomUUID()}`, name: name.trim(), house: house.trim(), audience: null, year: null, concentration: null,
      notes: parsed, hint: null, photo: photo ? { src: photo, credit: "Your photo" } : null, source: null, ...(dupe.trim() ? { dupeOf: dupe.trim() } : {}),
    }, shelf);
    onDone();
  }
  return (
    <form onSubmit={(e) => submit(e, "cabinet")}>
      <h2>Enter by hand</h2>
      <label className="field"><span>Name</span><input value={name} onChange={(e) => setName(e.target.value)} maxLength={120} autoFocus /></label>
      <label className="field"><span>House</span><input value={house} onChange={(e) => setHouse(e.target.value)} maxLength={120} placeholder="The brand" /></label>
      <label className="field"><span>Dupe of (optional)</span><input value={dupe} onChange={(e) => setDupe(e.target.value)} maxLength={120} placeholder={knownOriginal({ name, house }) ?? "Creed Aventus"} /></label>
      <label className="field"><span>Notes, separated by commas</span><textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="bergamot, lavender, vanilla" /></label>
      <p className="muted" role="status">{moods.length ? `Will be filed under ${moods.map((m) => MOODS[m].label).join(", ")}.` : "Add a few notes and it files itself."}</p>
      <Accords notes={parsed} />
      <PhotoPicker onPick={setPhoto} label={photo ? "Choose a different photo" : "Add a photo"} />
      {photo && <div className="frame sample"><Bottle scent={{ name, house, notes: parsed, photo: { src: photo } }} /></div>}
      {error && <p className="error" role="alert">{error}</p>}
      <div className="actions">
        <button className="btn" type="submit">I own it</button>
        <button className="btn ghost" type="button" onClick={(e) => submit(e, "coveted")}>I want it</button>
        <button className="link" type="button" onClick={onBack}>Back to search</button>
      </div>
    </form>
  );
}

function PhotoPicker({ onPick, label }: { onPick: (src: string) => void; label: string }) {
  const [error, setError] = useState("");
  return (
    <>
      <label className="link filepick">
        {label}
        <input type="file" accept="image/*" onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (!f) return;
          try { setError(""); onPick(await shrink(f)); } catch (x) { setError((x as Error).message); }
        }} />
      </label>
      {error && <p className="error" role="alert">{error}</p>}
    </>
  );
}

function PhotoChooser({ scent, onPick }: { scent: Fragrance; onPick: (p: Photo) => void }) {
  const [found, setFound] = useState<Photo[] | "loading" | "failed" | null>(null);
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");
  async function open() {
    setFound("loading");
    try {
      const res = await fetch(`/api/fragrance?${new URLSearchParams({ name: scent.name, house: scent.house, choices: "1" })}`);
      if (!res.ok) throw 0;
      setFound((await res.json()).photos);
    } catch { setFound("failed"); }
  }
  const pick = (p: Photo) => { onPick(p); setFound(null); setUrl(""); setError(""); };
  function pasteLink(e: FormEvent) {
    e.preventDefault();
    const src = url.trim();
    if (!src.startsWith("https://") || src.length > 600) return setError("Paste a full image address that starts with https://");
    const probe = new Image();
    probe.referrerPolicy = "no-referrer";
    probe.onload = () => pick({ src, credit: "Linked photo" });
    probe.onerror = () => setError("No image loads from that address. Copy the address of the image itself, not its page.");
    probe.src = src;
  }
  if (found === null) return <button className="btn small ghost" onClick={open}>{scent.photo ? "Change photo" : "Choose a photo"}</button>;
  return (
    <div className="chooser">
      {found === "loading" ? <p className="muted" role="status">Looking for photos…</p>
        : found === "failed" || !found.length ? <p className="muted">No open photos found. Use your own, or paste a link.</p>
        : <div className="choices">{found.map((p, n) => (
            // eslint-disable-next-line @next/next/no-img-element
            <button key={p.src} onClick={() => pick(p)} aria-label={`Use photo ${n + 1}, ${p.credit}`}><img src={p.src} alt="" referrerPolicy="no-referrer" /></button>
          ))}</div>}
      <PhotoPicker label="Upload my own" onPick={(src) => pick({ src, credit: "Your photo" })} />
      <form onSubmit={pasteLink}>
        <label className="field"><span>Or paste an image link</span><input type="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://" /></label>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="actions"><button className="btn small" disabled={!url.trim()}>Use this link</button><button type="button" className="link" onClick={() => setFound(null)}>Cancel</button></div>
      </form>
    </div>
  );
}

/** The owner has the last word: name another original, say it is none, or go back to what is generally held. */
function DupeEditor({ item }: { item: Item }) {
  const { patch } = useFlacon();
  const [text, setText] = useState<string | null>(null);
  const said = dupeOf(item), known = knownOriginal(item);
  const save = (dupe: string | undefined) => { patch(item.id, { dupeOf: dupe }); setText(null); };
  if (text === null) return <button className="link" onClick={() => setText(said ?? "")}>{said ? "Change this" : "Is it a dupe? Say of what"}</button>;
  return (
    <form className="dupeform" onSubmit={(e) => { e.preventDefault(); if (text.trim()) save(text.trim() === known ? undefined : text.trim()); }}>
      <label className="field"><span>Dupe of</span><input value={text} onChange={(e) => setText(e.target.value)} maxLength={120} placeholder="House and name, like Creed Aventus" autoFocus /></label>
      <div className="actions">
        <button className="btn small" disabled={!text.trim()}>Save</button>
        {said && <button type="button" className="link" onClick={() => save(known ? "" : undefined)}>Not a dupe</button>}
        {known && item.dupeOf !== undefined && <button type="button" className="link" onClick={() => save(undefined)}>Use {known}</button>}
        <button type="button" className="link" onClick={() => setText(null)}>Cancel</button>
      </div>
    </form>
  );
}

export function DetailDialog({ scent, onClose }: { scent: Fragrance; onClose: () => void }) {
  const { items, add, patch, remove } = useFlacon();
  const item = items.find((i) => i.id === scent.id);
  const f = item ?? scent;
  const dupes = knownDupes(f);
  const moods = moodsOf(f);
  const auto = moodsOf({ ...f, moods: null });
  const { seasons } = classify(f.notes, f.concentration ?? undefined);
  const [editNotes, setEditNotes] = useState<string | null>(null);
  const toggle = (m: Mood) => patch(f.id, { moods: moods.includes(m) ? moods.filter((x) => x !== m) : [...moods, m] });
  const tiers = ([["top", "Opening"], ["heart", "Heart"], ["base", "Drydown"]] as const).filter(([k]) => f.notes[k].length);

  return (
    <Modal label={f.name} onClose={onClose} wide>
      <div className="detail">
        <div className="stage"><div className="frame"><Bottle scent={f} eager /></div></div>
        <div className="facts">
          <h2>{f.name}</h2>
          <p className="house">{f.house}</p>
          <Dupe scent={f} />
          {item && <DupeEditor item={item} />}
          <p className="muted">{[f.concentration, f.year, seasons.length === 4 ? "Any season" : seasons.join(", ")].filter(Boolean).join(" / ")}</p>
          
          <h3>Filed under</h3>
          {item ? (
            <>
              <div className="chips">
                {MOOD_KEYS.map((m) => <button key={m} className="chip" aria-pressed={moods.includes(m)} onClick={() => toggle(m)}>{MOODS[m].label}<small>{MOODS[m].gloss}</small></button>)}
              </div>
              {item.moods && auto.length > 0 && <button className="link" onClick={() => patch(f.id, { moods: null })}>Restore automatic filing</button>}
            </>
          ) : <p>{moods.map((m) => `${MOODS[m].label} (${MOODS[m].gloss.toLowerCase()})`).join(", ")}</p>}

          <h3>Notes</h3>
          {editNotes !== null ? (
            <form onSubmit={(e) => { e.preventDefault(); patch(f.id, { notes: { top: [], heart: split(editNotes), base: [] }, moods: null, hint: null }); setEditNotes(null); }}>
              <label className="field"><span>Notes, separated by commas</span><textarea rows={3} value={editNotes} onChange={(e) => setEditNotes(e.target.value)} autoFocus /></label>
              <div className="actions"><button className="btn small">Save notes</button><button type="button" className="link" onClick={() => setEditNotes(null)}>Cancel</button></div>
            </form>
          ) : (
            <>
              {tiers.length > 1 ? <dl className="pyramid">{tiers.map(([k, label]) => <div key={k}><dt>{label}</dt><dd>{f.notes[k].join(", ")}</dd></div>)}</dl>
                : <p>{tiers.length ? f.notes[tiers[0][0]].join(", ") : "No notes yet. Add them and it files itself."}</p>}
              {item && (f.id.startsWith("own-") || !tiers.length) && <button className="link" onClick={() => setEditNotes(Object.values(f.notes).flat().join(", "))}>{tiers.length ? "Edit notes" : "Add notes"}</button>}
            </>
          )}

          {tiers.length > 0 && <><h3>Character</h3><Accords notes={f.notes} /></>}

          {dupes.length > 0 && <><h3>Known dupes</h3><p>{dupes.join(", ")}</p></>}

          {item?.shelf === "cabinet" && (
            <>
              <h3>Your rating</h3>
              <div className="stars" role="group" aria-label="Rating">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button key={n} aria-label={`${n} of 5`} aria-pressed={item.rating >= n} onClick={() => patch(f.id, { rating: item.rating === n ? 0 : n })}>
                    <svg viewBox="0 0 20 24" width="20" height="24" aria-hidden="true"><path d="M10 2c4 6 7 9 7 13a7 7 0 0 1-14 0c0-4 3-7 7-13Z" /></svg>
                  </button>
                ))}
              </div>
            </>
          )}

          <div className="actions">
            {item?.shelf === "cabinet" && <WearToday item={item} />}
            {item?.shelf !== "cabinet" && <button className="btn" onClick={() => add(f, "cabinet")}>{item ? "It’s mine now" : "I own it"}</button>}
            {!item && <button className="btn ghost" onClick={() => add(f, "coveted")}>I want it</button>}
            {item && <button className="link danger" onClick={() => { remove(f.id); onClose(); }}>Remove</button>}
          </div>
          {item && (
            <div className="photoactions">
              <PhotoChooser scent={f} onPick={(photo) => patch(f.id, { photo, noPhoto: false })} />
              {f.photo && <button className="link" onClick={() => patch(f.id, { photo: null, noPhoto: true })}>Remove photo</button>}
            </div>
          )}
          {f.photo?.credit && <p className="muted small">Photo: {f.photo.href ? <a href={f.photo.href} target="_blank" rel="noreferrer">{f.photo.credit}</a> : f.photo.credit}</p>}
          {f.source && <p className="muted small">Notes from <a href={f.source.url} target="_blank" rel="noreferrer">{f.source.label}</a></p>}
        </div>
      </div>
      <Toast />
    </Modal>
  );
}
