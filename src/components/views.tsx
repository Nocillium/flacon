"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { askFor, unheld, wearNow, type Pick, type Suggestions } from "@/lib/ask";
import { ACCORDS, MOODS, MOOD_KEYS, moodsOf, type Accord, type Mood } from "@/lib/scent";
import { normalize } from "@/lib/text";
import { EMPTY, type Audience, type Cabinet, type Fragrance, type Item, type Notes, type Photo, type Profile } from "@/lib/types";
import { AddDialog, DetailDialog, Toast } from "./dialogs";
import { Bottle, NO_NOTES, getRecord, useRecord } from "./parts";
import { FlaconProvider, useFlacon } from "./store";

const NAV = [
  ["/", "Cabinet", "What you own"],
  ["/coveted", "Coveted", "Your wishlist"],
  ["/kindred", "Kindred", "Suggestions"],
  ["/profile", "Profile", "Your taste"],
] as const;

export function Shell({ children }: { children: ReactNode }) {
  return <FlaconProvider><Frame>{children}</Frame></FlaconProvider>;
}

function Frame({ children }: { children: ReactNode }) {
  const { ready, cabinet } = useFlacon();
  const path = usePathname();
  const [adding, setAdding] = useState(false);
  if (!ready) return <main className="loading" role="status"><span className="mark">Flacon</span></main>;
  if (!cabinet.profile) return <Onboarding />;
  return (
    <>
      <header className="top">
        <Link href="/" className="mark">Flacon</Link>
        <nav aria-label="Main">
          {NAV.map(([href, label, gloss]) => (
            <Link key={href} href={href} aria-current={path === href ? "page" : undefined}><b>{label}</b><small>{gloss}</small></Link>
          ))}
        </nav>
        <button className="btn addbtn" onClick={() => setAdding(true)}><svg viewBox="0 0 20 20" width="17" height="17" aria-hidden="true"><circle cx="8.5" cy="8.5" r="5.5" /><path d="m13 13 5 5" /></svg>Find a fragrance</button>
      </header>
      <main>{children}</main>
      {adding ? <AddDialog onClose={() => setAdding(false)} /> : <Toast />}
    </>
  );
}

const AUDIENCES: [Audience, string, string][] = [
  ["f", "Female", "Feminine and unisex scents"],
  ["m", "Male", "Masculine and unisex scents"],
  ["u", "Open to everything", "No filter at all"],
];
const LOVES: [Accord, string][] = [
  ["citrus", "Bergamot, grapefruit"], ["aquatic", "Sea salt, rain"], ["aromatic", "Lavender, sage"], ["floral", "Rose, peony"],
  ["white", "Jasmine, tuberose"], ["fruity", "Pear, cherry"], ["gourmand", "Vanilla, coffee"], ["spice", "Cinnamon, saffron"],
  ["amber", "Resin, incense"], ["wood", "Cedar, sandalwood"], ["smoke", "Leather, oud"], ["musk", "Skin, clean linen"],
];

function TasteFields({ audience, setAudience, loves, setLoves }: { audience: Audience | null; setAudience: (a: Audience) => void; loves: Accord[]; setLoves: (l: Accord[]) => void }) {
  return (
    <>
      <fieldset>
        <legend>Who are we choosing for?</legend>
        <div className="who">
          {AUDIENCES.map(([k, label, sub]) => (
            <label key={k} className="opt"><input type="radio" name="audience" checked={audience === k} onChange={() => setAudience(k)} /><b>{label}</b><small>{sub}</small></label>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend>What do you love to smell?</legend>
        <p className="muted">Pick as many as you like, or skip this.</p>
        <div className="loves">
          {LOVES.map(([k, eg]) => (
            <label key={k} className="opt love"><input type="checkbox" checked={loves.includes(k)} onChange={() => setLoves(loves.includes(k) ? loves.filter((x) => x !== k) : [...loves, k])} />
              <b>{ACCORDS[k].label}</b><small>{eg}</small></label>
          ))}
        </div>
      </fieldset>
    </>
  );
}

/** Real bottles from the live library. Until they arrive, or if they cannot, the panel is simply dark. */
function HeroPhotos() {
  const { s } = useSuggestions(EMPTY);
  return <div className="mosaic" aria-hidden="true">{s?.kin.slice(0, 4).map((p) => <HeroPhoto key={p.ref} id={p.ref} />)}</div>;
}
function HeroPhoto({ id }: { id: string }) {
  const r = useRecord(id);
  return typeof r === "string" ? <span className="plate pending" /> : <Bottle scent={r} eager />;
}

function Onboarding() {
  const { saveProfile, openBackup, say } = useFlacon();
  const [audience, setAudience] = useState<Audience | null>(null);
  const [loves, setLoves] = useState<Accord[]>([]);
  const [restore, setRestore] = useState(false);
  return (
    <div className="onboard">
      <div className="hero">
        <HeroPhotos />
        <p className="mark">Flacon</p>
        <h1>Every bottle you own, and the one to wear tonight.</h1>
      </div>
      <div className="onform">
        {restore ? <KeyForm open={openBackup} onBack={() => setRestore(false)} say={say} /> : (
          <form onSubmit={(e) => { e.preventDefault(); if (audience) { saveProfile({ audience, loves }); scrollTo(0, 0); } }}>
            <TasteFields {...{ audience, setAudience, loves, setLoves }} />
            <div className="actions">
              <button className="btn" disabled={!audience}>Open my cabinet</button>
              <button type="button" className="link" onClick={() => setRestore(true)}>I have a backup key</button>
            </div>
          </form>
        )}
      </div>
      <Toast />
    </div>
  );
}

function KeyForm({ open, onBack, say }: { open: (k: string) => Promise<void>; onBack?: () => void; say: (s: string) => void }) {
  const [key, setKey] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try { await open(key); say("Cabinet restored."); } catch (x) { setError((x as Error).message); } finally { setBusy(false); }
  }
  return (
    <form onSubmit={submit}>
      <label className="field"><span>Backup key</span><input value={key} onChange={(e) => setKey(e.target.value)} autoComplete="off" spellCheck={false} /></label>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="actions"><button className="btn" disabled={!key || busy}>{busy ? "Restoring…" : "Restore cabinet"}</button>{onBack && <button type="button" className="link" onClick={onBack}>Back</button>}</div>
    </form>
  );
}

/** Live suggestions for this ask; asked again only when the ask itself changes. */
function useSuggestions(cabinet: Cabinet) {
  const ask = JSON.stringify(askFor(cabinet));
  const [got, setGot] = useState<{ ask: string; s: Suggestions } | null>(null);
  const [tries, setTries] = useState(0);
  useEffect(() => {
    let on = true;
    fetch("/api/suggest", { method: "POST", headers: { "content-type": "application/json" }, body: ask })
      .then(async (r) => { if (!r.ok) throw 0; return r.json(); })
      .catch(() => ({ kin: [], gaps: [], down: true }))
      .then((s: Suggestions) => on && setGot({ ask, s }));
    return () => { on = false; };
  }, [ask, tries]);
  return { s: got?.s ?? null, stale: got?.ask !== ask, retry: () => { setGot(null); setTries((n) => n + 1); } };
}

function Card({ scent, onOpen, why, pending, children, lead }: { scent: { name: string; house: string; notes: Notes; photo: Photo | null }; onOpen: () => void; why: string; pending?: boolean; children?: ReactNode; lead?: boolean }) {
  return (
    <li className={lead ? "card lead" : "card"}>
      <button className="cardmain" onClick={onOpen}>
        <span className="frame"><Bottle scent={scent} pending={pending} /></span>
        <span className="cap"><b className="cardname">{scent.name}</b><span className="house">{scent.house}</span><span className="filed">{why}</span></span>
      </button>
      {children}
    </li>
  );
}

const PERIOD = (h: number) => (h >= 5 && h < 12 ? "this morning" : h >= 12 && h < 17 ? "this afternoon" : h >= 17 && h < 21 ? "this evening" : "tonight");

/** The cabinet opens on an answer: what to wear right now. */
function Tonight({ items, onOpen }: { items: Item[]; onOpen: (id: string) => void }) {
  const now = new Date();
  const pick = wearNow(items, now);
  if (!pick) return null;
  const { item, mood } = pick;
  const tiers = ([["top", "Opening"], ["heart", "Heart"], ["base", "Drydown"]] as const).filter(([k]) => item.notes[k].length);
  return (
    <section className="tonight" aria-label={`Wear ${PERIOD(now.getHours())}`}>
      <div className="frame"><Bottle scent={item} eager /></div>
      <div className="say">
        <p className="lede">Wear {PERIOD(now.getHours())}</p>
        <h2>{item.name}</h2>
        <p className="house">{item.house}</p>
        <p className="line"><b>{MOODS[mood].label}.</b> {MOODS[mood].line}</p>
        <dl className="pyramid">{tiers.map(([k, label]) => <div key={k}><dt>{label}</dt><dd>{item.notes[k].slice(0, 4).join(", ")}</dd></div>)}</dl>
        <button className="btn ghost" onClick={() => onOpen(item.id)}>See this fragrance</button>
      </div>
    </section>
  );
}

export function ShelfView({ shelf }: { shelf: Item["shelf"] }) {
  const { items, add } = useFlacon();
  const [mood, setMood] = useState<Mood | null>(null);
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<"new" | "name" | "rating">("new");
  const [openId, setOpen] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const mine = items.filter((i) => i.shelf === shelf);
  const counts = new Map(MOOD_KEYS.map((m) => [m, mine.filter((i) => moodsOf(i).includes(m)).length]));
  const active = mood && counts.get(mood) ? mood : null; // a mood can empty out under you
  const words = normalize(q);
  const shown = mine
    .filter((i) => (!active || moodsOf(i).includes(active)) && normalize(`${i.name} ${i.house}`).includes(words))
    .sort((a, b) => (sort === "name" ? a.name.localeCompare(b.name) : sort === "rating" ? b.rating - a.rating : 0));
  const unfiled = mine.filter((i) => !moodsOf(i).length).length;
  const open = items.find((i) => i.id === openId);
  const own = shelf === "cabinet";

  return (
    <>
      {own && <Tonight items={items} onOpen={setOpen} />}
      <div className="pagehead">
        <h1>{own ? "Cabinet" : "Coveted"}</h1>
        <p>{active ? MOODS[active].line : own ? (mine.length ? `${mine.length} ${mine.length === 1 ? "bottle" : "bottles"}, filed by when to wear them.` : "Your fragrances, filed by when to wear them.") : "The ones you are still thinking about."}</p>
      </div>
      {mine.length === 0 ? (
        <div className="empty">
          <p>{own ? "Start with the bottle you reach for most." : "Save a scent you would like to try."}</p>
          <div className="actions"><button className="btn" onClick={() => setAdding(true)}>Find a fragrance</button><Link className="link" href="/kindred">See suggestions</Link></div>
        </div>
      ) : (
        <>
          <div className="bar">
            <div className="tabs" role="group" aria-label="Filter by mood">
              <button aria-pressed={!active} onClick={() => setMood(null)}>All<small>{mine.length}</small></button>
              {MOOD_KEYS.filter((m) => counts.get(m)).map((m) => (
                <button key={m} aria-pressed={active === m} onClick={() => setMood(active === m ? null : m)}>{MOODS[m].label}<small>{MOODS[m].gloss} {counts.get(m)}</small></button>
              ))}
            </div>
            <div className="tools">
              <input type="search" aria-label="Filter this list" placeholder="Filter by name" value={q} onChange={(e) => setQ(e.target.value)} />
              <select aria-label="Sort" value={sort} onChange={(e) => setSort(e.target.value as typeof sort)}><option value="new">Newest</option><option value="name">A to Z</option>{own && <option value="rating">Top rated</option>}</select>
            </div>
          </div>
          {unfiled > 0 && <p className="muted">{unfiled === 1 ? "One fragrance is" : `${unfiled} fragrances are`} unfiled. Open it to add notes or choose moods.</p>}
          {shown.length ? (
            <ul className="grid">
              {shown.map((i) => (
                <Card key={i.id} scent={i} why={moodsOf(i).slice(0, 3).map((m) => MOODS[m].label).join(", ")} onOpen={() => setOpen(i.id)}>
                  {!own && <div className="pair"><button className="btn small ghost" onClick={() => add(i, "cabinet")}>It’s mine now</button></div>}
                </Card>
              ))}
            </ul>
          ) : <p className="muted">No match for “{q}” here.</p>}
        </>
      )}
      {open && <DetailDialog key={open.id} scent={open} onClose={() => setOpen(null)} />}
      {adding && <AddDialog onClose={() => setAdding(false)} />}
    </>
  );
}

function PickCard({ pick, lead, onOpen }: { pick: Pick; lead?: boolean; onOpen: (f: Fragrance) => void }) {
  const { add, say } = useFlacon();
  const rec = useRecord(pick.ref);
  const full = typeof rec === "string" ? null : rec;
  const run = (f: (x: Fragrance) => void) => getRecord(pick.ref).then(f, (e: Error) => say(e.message));
  return (
    <Card scent={full ?? { ...pick, notes: NO_NOTES, photo: null }} pending={rec === "loading"} why={pick.why} lead={lead} onOpen={() => run(onOpen)}>
      <div className="pair"><button className="btn small ghost" onClick={() => run((f) => add(f, "coveted"))}>I want it</button><button className="link" onClick={() => run((f) => add(f, "cabinet"))}>I own it</button></div>
    </Card>
  );
}

export function KindredView() {
  const { cabinet, items } = useFlacon();
  const [open, setOpen] = useState<Fragrance | null>(null);
  const { s: raw, stale, retry } = useSuggestions(cabinet);
  const s = raw && unheld(raw, items);
  const p = cabinet.profile!;
  return (
    <>
      <div className="pagehead">
        <h1>Kindred</h1>
        <p>Found live from {items.length ? "your shelves and ratings" : "the scents you said you love"}, {p.audience === "u" ? "with no filter" : p.audience === "m" ? "leaning masculine" : "leaning feminine"}. <Link href="/profile">Change this</Link></p>
      </div>
      {!s ? <ul className="grid" aria-busy="true">{[0, 1, 2, 3, 4, 5, 6, 7].map((n) => <li key={n} className="card"><div className="frame"><span className="plate pending" /></div></li>)}</ul>
        : s.down ? <div className="empty"><p>Suggestions could not be loaded. The fragrance library may be busy.</p><button className="btn" onClick={retry}>Try again</button></div> : (
        <div className={stale ? "stale" : undefined}>
          {s.kin.length > 0 && <section><h2 className="rowtitle">Close to your heart</h2><ul className={s.kin.length > 4 ? "grid withlead" : "grid"}>{s.kin.map((x, n) => <PickCard key={x.ref} pick={x} lead={n === 0 && s.kin.length > 4} onOpen={setOpen} />)}</ul></section>}
          {s.gaps.map((g) => (
            <section key={g.mood}>
              <h2 className="rowtitle">{items.some((i) => i.shelf === "cabinet") ? `Your cabinet has no ${MOODS[g.mood].label}` : `To begin your ${MOODS[g.mood].label}`}</h2>
              <p className="muted">{MOODS[g.mood].line}</p>
              <ul className="grid">{g.picks.map((x) => <PickCard key={x.ref} pick={x} onOpen={setOpen} />)}</ul>
            </section>
          ))}
        </div>
      )}
      {open && <DetailDialog key={open.id} scent={open} onClose={() => setOpen(null)} />}
    </>
  );
}

export function ProfileView() {
  const { cabinet, saveProfile, say, vault, startBackup, openBackup, unlink } = useFlacon();
  const p = cabinet.profile as Profile;
  const [audience, setAudience] = useState<Audience | null>(p.audience);
  const [loves, setLoves] = useState<Accord[]>(p.loves);
  const [key, setKey] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const run = async (f: () => Promise<void>) => { setBusy(true); try { await f(); } catch (e) { say((e as Error).message); } finally { setBusy(false); } };
  const group = (k: string) => k.match(/.{1,5}/g)!.join("-");
  return (
    <>
      <div className="pagehead"><h1>Profile</h1><p>What guides your suggestions.</p></div>
      <form className="narrow" onSubmit={(e) => { e.preventDefault(); if (audience) { saveProfile({ audience, loves }); say("Taste saved. Your suggestions are updated."); } }}>
        <TasteFields {...{ audience, setAudience, loves, setLoves }} />
        <button className="btn">Save taste</button>
      </form>
      <section className="narrow backup">
        <h2>Backup</h2>
        {!vault.available ? <p>Your cabinet is saved in this browser on this device.</p> : vault.linked ? (
          <>
            <p role="status">{vault.state === "error" ? "The last backup failed. Your changes are safe in this browser and will be tried again." : vault.state === "saving" ? "Backing up…" : "This device is backed up."}</p>
            {key && <div className="keybox"><p>Keep this key somewhere safe. It opens your cabinet on any device and is shown only once.</p><code>{group(key)}</code>
              <button className="btn small" onClick={() => navigator.clipboard.writeText(group(key)).then(() => say("Key copied."), () => say("Copying is blocked here. Select the key and copy it."))}>Copy key</button></div>}
            <button className="link" disabled={busy} onClick={() => run(async () => { await unlink(); setKey(null); say("This device is unlinked. The backup is kept."); })}>Unlink this device</button>
          </>
        ) : (
          <>
            <p>Your cabinet lives in this browser. Back it up to open it on your phone or another computer. No email or password needed.</p>
            <button className="btn" disabled={busy} onClick={() => run(async () => setKey(await startBackup()))}>Back up my cabinet</button>
            <details><summary>I already have a key</summary><KeyForm open={openBackup} say={say} /></details>
          </>
        )}
      </section>
      <p className="muted small narrow">Search, notes, suggestions and most photos come live from <a href="https://www.scento.com/developers/perfume-api" target="_blank" rel="noreferrer">Scento</a>. Other photos come from <a href="https://world.openbeautyfacts.org" target="_blank" rel="noreferrer">Open Beauty Facts</a> and <a href="https://commons.wikimedia.org" target="_blank" rel="noreferrer">Wikimedia Commons</a> contributors. Flacon is not affiliated with any perfume house.</p>
    </>
  );
}
