"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { periodOf, type Period } from "@/lib/ask";
import { BOOT_PLACE } from "@/lib/boot";
import { MOODS, moodsOf } from "@/lib/scent";
import { Bottle, NO_NOTES, useRecord } from "./parts";
import type { Stage } from "./stage";

/* Start fetching the 3D the moment we know a newcomer is here, alongside everything else instead of after it. */
const fetchStage = () => import("./stage");
declare global { interface Window { __poster?: (el: HTMLElement, step: number) => void; __queued?: boolean } }
if (typeof window !== "undefined" && document.documentElement.dataset.first && !(navigator as { connection?: { saveData?: boolean } }).connection?.saveData) fetchStage().catch(() => {});

const KEY = "flacon.welcomed";
export const welcomed = () => { try { return localStorage.getItem(KEY) !== null; } catch { return true; } };
const remember = () => { try { localStorage.setItem(KEY, "1"); } catch { /* shown again next time */ } };

/* The introduction unfolds as a perfume does: the spray, then the three stages of its life on skin. */
const STEPS = [["Spray", "Welcome"], ["Opening", "Add your bottles"], ["Heart", "Know when to wear them"], ["Drydown", "Go further"]] as const;
const DEMO: Record<Period, { ref: string; name: string; house: string }> = {
  morning: { ref: "acqua-di-gio-giorgio-armani", name: "Acqua di Giò", house: "Giorgio Armani" },
  afternoon: { ref: "club-de-nuit-milestone-armaf", name: "Club de Nuit Milestone", house: "Armaf" },
  evening: { ref: "libre-yves-saint-laurent", name: "Libre", house: "Yves Saint Laurent" },
  night: { ref: "khamrah-lattafa", name: "Khamrah", house: "Lattafa" },
};
const BAR: Record<Period | "photo", string> = { morning: "#352d25", afternoon: "#2c3c36", evening: "#37231c", night: "#151d2c", photo: "#0b1817" };
const PERIODS = Object.keys(DEMO) as Period[];

function Photo({ id }: { id: Period }) {
  const d = DEMO[id], r = useRecord(d.ref);
  return <Bottle scent={typeof r === "string" ? { ...d, notes: NO_NOTES, photo: null } : r} pending={r === "loading"} eager />;
}

function Adding({ onPhoto }: { onPhoto: (p: Period) => void }) {
  const [p, setP] = useState<Period>("night");
  const r = useRecord(DEMO[p].ref);
  const row = useRef<HTMLDivElement>(null);
  useEffect(() => { const el = row.current, on = el?.querySelector<HTMLElement>('[aria-pressed="true"]'); if (el && on) el.scrollLeft = on.offsetLeft - el.offsetLeft - (el.clientWidth - on.offsetWidth) / 2; }, [p]);
  const moods = typeof r === "string" ? [] : moodsOf(r).slice(0, 4);
  return (
    <>
      <p><span className="wide">Search by name or house. The photo and notes arrive by themselves, and Flacon files each bottle by when to wear it. Try one.</span><span className="slim">Each one files itself by when to wear it. Try one.</span></p>
      <div className="wtry" ref={row} role="group" aria-label="Try adding a bottle">{PERIODS.map((k) => <button key={k} aria-pressed={p === k} onClick={() => { setP(k); onPhoto(k); }}>{DEMO[k].name}</button>)}</div>
      <div className="wresult"><span className="frame"><Photo key={p} id={p} /></span><p className="wfiled" aria-live="polite">{moods.length ? <>Filed under {moods.map((m, n) => <span key={p + m} style={{ animationDelay: `${n * 110}ms` }}>{MOODS[m].label}<small>{MOODS[m].gloss}</small></span>)}</> : r === "failed" ? "The library is resting. Yours will file itself the same way." : "Reading its notes…"}</p></div>
    </>
  );
}

const clock = (h: number) => new Intl.DateTimeFormat(undefined, { hour: "numeric" }).format(new Date(2026, 0, 1, h));
const SAY: Record<Period, string> = { morning: "Wear this morning", afternoon: "Wear this afternoon", evening: "Wear this evening", night: "Wear tonight" };
function Wearing({ hour, setHour }: { hour: number; setHour: (h: number) => void }) {
  const p = periodOf(new Date(2026, 0, 1, hour));
  return (
    <>
      <p><span className="wide">Open Flacon and it has already chosen, from your own bottles, for this hour. Drag through a day and watch it change its mind.</span><span className="slim">It picks from your own bottles for this very hour. Drag through a day.</span></p>
      <label className="wtime"><span><b>{clock(hour)}</b><em>{SAY[p]}: {DEMO[p].name}</em></span><span className="frame" aria-hidden="true"><Photo key={p} id={p} /></span>
        <input type="range" min={0} max={23} step={1} value={(hour + 19) % 24} aria-valuetext={`${clock(hour)}, ${SAY[p]}: ${DEMO[p].name}`} aria-label="Time of day" onChange={(e) => setHour((Number(e.target.value) + 5) % 24)} />
      </label>
    </>
  );
}

const MORE = [["Coveted", "Keep the ones you are dreaming about.", "The ones you dream about."], ["Kindred", "Meet scents chosen for your taste.", "Scents chosen for you."], ["Collections", "See what others own. Yours stays private until you share it.", "See what others wear."], ["Events", "Find people to smell things with, in public places.", "Meet and smell together."]] as const;

export function Welcome({ onDone, last }: { onDone: () => void; last: string }) {
  const [step, setStep] = useState(0);
  const [hour, setHour] = useState(() => new Date().getHours());
  const [tried, setTried] = useState<Period>("night");
  const [look, setLook] = useState<"loading" | "3d" | "photo">("loading");
  const [spraying, setSpraying] = useState(false);
  const ready = useRef<Promise<unknown>>(Promise.resolve());
  const canvas = useRef<HTMLCanvasElement>(null);
  const stage = useRef<Stage | null>(null);
  const head = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);
  const now = periodOf(new Date());
  const shown: Period = step === 1 ? tried : step === 2 ? periodOf(new Date(2026, 0, 1, hour)) : step === 3 ? "evening" : now;
  const finish = useCallback(() => { remember(); scrollTo(0, 0); onDone(); }, [onDone]);
  const go = useCallback((n: number) => {
    if (n >= STEPS.length) return finish();
    if (n < 0) return;
    moved.current = true;
    setStep(n);
  }, [finish]);
  /* The 3D bottle is an extra: if the device cannot draw it, photographs take its place and nothing else changes. */
  useEffect(() => {
    let on = true;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    const build = () => fetchStage().then(async ({ createStage }) => {
      if (!on || !canvas.current) return;
      const made = await createStage(canvas.current, { reduced: reduced.matches, gone: () => !on, onLost: (why) => { console.warn("[welcome] 3D stopped:", why); setLook("photo"); } });
      if (!on) return made.dispose();
      stage.current = made;
      stage.current.setPeriod(at.current.shown, true);
      stage.current.setStep(at.current.step, true);
      setLook("3d");
    }).catch((e) => { console.warn("[welcome] 3D unavailable:", e instanceof Error ? e.message : e); if (on) setLook("photo"); else return; });
    if ((navigator as { connection?: { saveData?: boolean } }).connection?.saveData) setLook("photo"); else ready.current = build();
    return () => { on = false; stage.current?.dispose(); stage.current = null; };
  }, []);
  const at = useRef({ step, shown });
  at.current = { step, shown };
  useEffect(() => { stage.current?.setStep(step); }, [step]);
  useEffect(() => { stage.current?.setPeriod(shown); }, [shown]);
  /* On phones the bottle stands above the words, so it needs to know where they start. */
  useEffect(() => {
    const el = head.current?.parentElement;
    if (!el) return;
    const tell = () => { const first = el.firstElementChild; if (first) stage.current?.setFloor(first.getBoundingClientRect().top + scrollY); };
    const watch = new ResizeObserver(tell);
    watch.observe(el);
    tell();
    addEventListener("resize", tell);
    return () => { watch.disconnect(); removeEventListener("resize", tell); };
  }, [step, look]);
  useEffect(() => { if (moved.current) { head.current?.focus({ preventScroll: true }); scrollTo(0, 0); } }, [step]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.altKey || e.ctrlKey || e.metaKey) return; // the time slider needs its arrows
      if (e.key === "ArrowRight" && step < STEPS.length - 1) go(step + 1);
      else if (e.key === "ArrowLeft") go(step - 1);
      else if (e.key === "Escape") finish();
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [finish, go, step]);
  const touch = useRef<{ x: number; y: number } | null>(null);
  async function spray() {
    if (spraying) return;
    setSpraying(true);
    // Pressed before the bottle is built: give it a moment, but never hold anyone up for long.
    if (!stage.current) await Promise.race([ready.current, new Promise((r) => setTimeout(r, 2500))]);
    await stage.current?.spray();
    setSpraying(false);
    if (at.current.step === 0 && canvas.current) go(1); // unless they moved on or skipped meanwhile
  }

  /* The phone's status bar takes the colour of the light in the room. */
  useEffect(() => {
    const m = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (!m) return;
    const was = m.content;
    return () => { m.content = was; };
  }, []);
  useEffect(() => { document.querySelector('meta[name="theme-color"]')?.setAttribute("content", BAR[look === "photo" ? "photo" : shown]); }, [shown, look]);
  const poster = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const put = () => { if (poster.current) window.__poster?.(poster.current, step); };
    put();
    document.fonts?.ready.then(put);
    addEventListener("resize", put);
    return () => removeEventListener("resize", put);
  }, [step, look]);
  const pressed = useRef(false);
  useEffect(() => { if (window.__queued && !pressed.current) { pressed.current = true; window.__queued = false; void spray(); } });

  return (
    <main className="welcome" data-light={shown} data-look={look} data-side={step % 2 ? "left" : "right"} data-spraying={spraying || undefined}
      onTouchStart={(e) => { touch.current = e.target instanceof HTMLInputElement || e.touches.length > 1 ? null : { x: e.touches[0].clientX, y: e.touches[0].clientY }; }}
      onTouchEnd={(e) => { const t = touch.current, end = e.changedTouches[0]; touch.current = null; if (!t) return; const dx = end.clientX - t.x; if (Math.abs(dx) > 60 && Math.abs(dx) > 2 * Math.abs(end.clientY - t.y)) { if (dx > 0) go(step - 1); else if (step < STEPS.length - 1) go(step + 1); } }}>
      <canvas ref={canvas} className="wstage3d" aria-hidden="true" hidden={look === "photo"} />
      {look !== "photo" && <div className="wposter" ref={poster} aria-hidden="true" data-out={look === "3d" || undefined}>{/* eslint-disable-next-line @next/next/no-img-element */}<img src={`/welcome/${shown}.webp`} alt="" /></div>}
      {look === "photo" && <div className="wphoto" aria-hidden="true">{PERIODS.map((p) => <div key={p} data-on={p === shown || undefined}><Photo id={p} /></div>)}<i className="wlight" /></div>}
      <i className="wveil" aria-hidden="true" />
      <div className="wsay">
        <header><span className="mark">Flacon</span><button className="link" onClick={finish}>Skip</button></header>
        <section key={step} aria-label={`${STEPS[step][0]}, ${step + 1} of ${STEPS.length}`}>
          {step > 0 && <p className="wstage">{STEPS[step][0]}</p>}
          <h1 ref={head} tabIndex={-1}>{step === 0 ? "Welcome. Let’s find out what you’re wearing." : STEPS[step][1]}</h1>
          {step === 0 && <p><span className="wide">Flacon keeps your fragrances in one place and tells you which to reach for, morning to midnight. Like any good perfume, it opens up in a few moments.</span><span className="slim">All your fragrances in one place, and which to reach for, morning to midnight.</span></p>}
          {step === 1 && <Adding onPhoto={setTried} />}
          {step === 2 && <Wearing hour={hour} setHour={setHour} />}
          {step === 3 && <><p className="wide">What lingers, once your cabinet is yours.</p><dl className="wmore">{MORE.map(([k, v, short]) => <div key={k}><dt>{k}</dt><dd><span className="wide">{v}</span><span className="slim">{short}</span></dd></div>)}</dl></>}
          <div className="actions">
            {step === 0 ? <button className="btn" disabled={spraying} onClick={spray}>Spray to begin</button> : <><button className="btn" onClick={() => go(step + 1)}>{step === 3 ? last : "Next"}</button><button className="link" onClick={() => go(step - 1)}>Back</button></>}
          </div>
        </section>
        <nav aria-label="Introduction"><ol>{STEPS.map(([name], n) => <li key={name}><button aria-current={n === step ? "step" : undefined} data-past={n < step || undefined} onClick={() => go(n)}>{name}</button></li>)}</ol></nav>
      </div>
    </main>
  );
}

/** The first screen again, as plain HTML: shown by the inline script until React arrives and replaces it in place. */
export function Boot() {
  return (
    <section className="welcome wboot" data-look="loading" data-side="right">
      <span className="wposter" aria-hidden="true"><img alt="" /></span>
      <span className="wsay">
        <span className="whead"><span className="mark">Flacon</span></span>
        <section><h1>Welcome. Let’s find out what you’re wearing.</h1><p><span className="wide">Flacon keeps your fragrances in one place and tells you which to reach for, morning to midnight. Like any good perfume, it opens up in a few moments.</span><span className="slim">All your fragrances in one place, and which to reach for, morning to midnight.</span></p><span className="actions"><button type="button" className="btn">Spray to begin</button></span></section>
        <span className="wnav">{STEPS.map(([name], n) => <span key={name} data-on={n === 0 || undefined}>{name}</span>)}</span>
      </span>
      <script dangerouslySetInnerHTML={{ __html: BOOT_PLACE }} />
    </section>
  );
}
