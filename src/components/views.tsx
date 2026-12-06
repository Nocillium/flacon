"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { askFor, periodOf, unheld, wearNow, type Pick, type Suggestions } from "@/lib/ask";
import { ACCORDS, MOODS, MOOD_KEYS, moodsOf, type Accord, type Mood } from "@/lib/scent";
import { normalize } from "@/lib/text";
import { EMPTY, type Audience, type Cabinet, type Fragrance, type Item, type Notes, type Photo, type Profile } from "@/lib/types";
import { AccountPanel, AdoptPrompt, GoogleButton } from "./account";
import { dupeOf } from "@/lib/dupes";
import { AddDialog, DetailDialog, Toast } from "./dialogs";
import { WearToday } from "./diary";
import { Bottle, Dupe, NO_NOTES, getRecord, useRecord } from "./parts";
import { SalonProvider, useSalon } from "./salon-store";
import { Boot, Welcome, welcomed } from "./welcome";
import { FlaconProvider, useFlacon } from "./store";

const NAV = [
  ["/", "Cabinet", "What you own"],
  ["/events", "Events", "Sniff sessions"],
  ["/coveted", "Coveted", "Your wishlist"],
  ["/kindred", "Kindred", "Suggestions"],
  ["/calendar", "Calendar", "What you wore"],
  ["/collections", "Collections", "Other people’s"],
  ["/profile", "Profile", "Your taste"],
] as const;

export function Shell({ children }: { children: ReactNode }) {
  return <FlaconProvider><SalonProvider><Frame>{children}</Frame></SalonProvider></FlaconProvider>;
}

function Frame({ children }: { children: ReactNode }) {
  const { ready, cabinet } = useFlacon();
  const { me } = useSalon();
  const path = usePathname();
  const [adding, setAdding] = useState(false);
  const [seen, setSeen] = useState(false);
  const [intro, setIntro] = useState(false);
  useEffect(() => { const replay = () => { setIntro(true); scrollTo(0, 0); }; addEventListener("flacon:intro", replay); return () => removeEventListener("flacon:intro", replay); }, []);
  // Readable by anyone, set up or not.
  if ((path === "/privacy" || path === "/rules") && (!ready || !cabinet.profile)) return <main className="bare"><Link href="/" className="mark">Flacon</Link>{children}</main>;
  if (!ready) return <main className="loading" role="status"><span className="mark wait">Flacon</span><Boot /></main>;
  if (intro || (!cabinet.profile && !seen && !welcomed())) return <Welcome last={cabinet.profile ? "Back to Flacon" : "Set up my cabinet"} onDone={() => { setSeen(true); setIntro(false); }} />;
  if (!cabinet.profile) return <Onboarding />;
  return (
    <>
      <header className="top">
        <Link href="/" className="mark">Flacon</Link>
        <nav aria-label="Main">
          {NAV.map(([href, label, gloss]) => (
            <Link key={href} href={href} aria-current={path === href ? "page" : undefined}><b>{label}{href === "/collections" && !!me?.unread && <i className="dot" role="img" aria-label={`${me.unread} new`} />}</b><small>{gloss}</small></Link>
          ))}
        </nav>
        <button className="btn addbtn" onClick={() => setAdding(true)}><svg viewBox="0 0 20 20" width="17" height="17" aria-hidden="true"><circle cx="8.5" cy="8.5" r="5.5" /><path d="m13 13 5 5" /></svg>Find a fragrance</button>
      </header>
      <main><AdoptPrompt />{children}</main>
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
  const { saveProfile, account } = useFlacon();
  const [audience, setAudience] = useState<Audience | null>(null);
  const [loves, setLoves] = useState<Accord[]>([]);
  return (
    <div className="onboard">
      <div className="hero">
        <HeroPhotos />
        <p className="mark">Flacon</p>
        <h1>Every bottle you own, and the one to wear tonight.</h1>
      </div>
      <div className="onform">
        {account.user ? <p className="signedin">Signed in as <b>{account.user.email}</b>. Two questions and you are in.</p> : account.available && (
          <div className="signin"><p>Already have an account, or want your list on every device?</p><GoogleButton /><p className="muted small">Or carry on below without one. <Link href="/privacy">Privacy</Link></p></div>
        )}
        <form onSubmit={(e) => { e.preventDefault(); if (audience) { saveProfile({ audience, loves }); scrollTo(0, 0); } }}>
          <TasteFields {...{ audience, setAudience, loves, setLoves }} />
          <div className="actions"><button className="btn" disabled={!audience}>Open my cabinet</button></div>
        </form>
      </div>
      <Toast />
    </div>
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

function Card({ scent, onOpen, why, pending, children, lead }: { scent: { name: string; house: string; notes: Notes; photo: Photo | null; dupeOf?: string }; onOpen: () => void; why: string; pending?: boolean; children?: ReactNode; lead?: boolean }) {
  return (
    <li className={lead ? "card lead" : "card"}>
      <button className="cardmain" onClick={onOpen}>
        <span className="frame"><Bottle scent={scent} pending={pending} /></span>
        <span className="cap"><b className="cardname">{scent.name}</b><span className="house">{scent.house}</span><Dupe scent={scent} /><span className="filed">{why}</span></span>
      </button>
      {children}
    </li>
  );
}

const PERIOD = { morning: "this morning", afternoon: "this afternoon", evening: "this evening", night: "tonight" };

/** The time, kept current: a tab left open in the afternoon should know when night comes. */
function useNow() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const tick = () => { if (document.visibilityState === "visible") setNow(new Date()); };
    const t = setInterval(tick, 30_000);
    document.addEventListener("visibilitychange", tick);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", tick); };
  }, []);
  return now;
}

/** The cabinet opens on an answer: what to wear right now. */
function Tonight({ items, onOpen }: { items: Item[]; onOpen: (id: string) => void }) {
  const now = useNow();
  const pick = wearNow(items, now);
  const when = PERIOD[periodOf(now)];
  if (!pick) return items.some((i) => i.shelf === "cabinet") ? <p className="notice gap">Nothing in your cabinet is made for {when}. <Link href="/kindred">Find something that is</Link></p> : null;
  const { item, mood } = pick;
  const tiers = ([["top", "Opening"], ["heart", "Heart"], ["base", "Drydown"]] as const).filter(([k]) => item.notes[k].length);
  return (
    <section className="tonight" aria-label={`Wear ${when}`}>
      <div className="frame"><Bottle key={item.id} scent={item} eager /></div>
      <div className="say">
        <p className="lede">Wear {when}</p>
        <h2>{item.name}</h2>
        <p className="house">{item.house}</p>
        <Dupe scent={item} />
        <p className="line"><b>{MOODS[mood].label}.</b> {MOODS[mood].line}</p>
        <dl className="pyramid">{tiers.map(([k, label]) => <div key={k}><dt>{label}</dt><dd>{item.notes[k].slice(0, 4).join(", ")}</dd></div>)}</dl>
        <div className="actions"><WearToday item={item} className="btn" /><button className="btn ghost" onClick={() => onOpen(item.id)}>See this fragrance</button></div>
      </div>
    </section>
  );
}

export function ShelfView({ shelf }: { shelf: Item["shelf"] }) {
  const { items, add, account } = useFlacon();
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
    .filter((i) => (!active || moodsOf(i).includes(active)) && normalize(`${i.name} ${i.house} ${dupeOf(i) ?? ""}`).includes(words))
    .sort((a, b) => (sort === "name" ? a.name.localeCompare(b.name) : sort === "rating" ? b.rating - a.rating : 0));
  const unfiled = mine.filter((i) => !moodsOf(i).length).length;
  const open = items.find((i) => i.id === openId);
  const own = shelf === "cabinet";

  return (
    <>
      {own && <Tonight items={items} onOpen={setOpen} />}
      {own && account.available && <Link className="promo" href="/events"><b>Smell something new, together.</b><span>See upcoming sniff sessions</span></Link>}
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
              <input type="search" aria-label="Filter this list" placeholder="Filter by name or dupe" value={q} onChange={(e) => setQ(e.target.value)} />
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
  const { cabinet, saveProfile, say } = useFlacon();
  const p = cabinet.profile as Profile;
  const [audience, setAudience] = useState<Audience | null>(p.audience);
  const [loves, setLoves] = useState<Accord[]>(p.loves);
  return (
    <>
      <div className="pagehead"><h1>Profile</h1><p>What guides your suggestions.</p></div>
      <form className="narrow" onSubmit={(e) => { e.preventDefault(); if (audience) { saveProfile({ audience, loves }); say("Taste saved. Your suggestions are updated."); } }}>
        <TasteFields {...{ audience, setAudience, loves, setLoves }} />
        <button className="btn">Save taste</button>
      </form>
      <AccountPanel />
      <p><button className="link" onClick={() => dispatchEvent(new Event("flacon:intro"))}>See the introduction again</button></p>
      <p className="muted small narrow">Search, notes, suggestions and most photos come live from <a href="https://www.scento.com/developers/perfume-api" target="_blank" rel="noreferrer">Scento</a>. Other photos come from <a href="https://world.openbeautyfacts.org" target="_blank" rel="noreferrer">Open Beauty Facts</a> and <a href="https://commons.wikimedia.org" target="_blank" rel="noreferrer">Wikimedia Commons</a> contributors. “Dupe of” is the general opinion of fragrance wearers: it means the two are said to smell alike, not that they are the same or made by the same house. Flacon is not affiliated with any perfume house.</p>
    </>
  );
}
