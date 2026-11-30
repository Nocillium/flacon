"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { periodOf, type Period } from "@/lib/ask";
import { MOODS, moodsOf } from "@/lib/scent";
import { Bottle, NO_NOTES, useRecord } from "./parts";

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
const PERIODS = Object.keys(DEMO) as Period[];

function Photo({ id }: { id: Period }) {
  const d = DEMO[id], r = useRecord(d.ref);
  return <Bottle scent={typeof r === "string" ? { ...d, notes: NO_NOTES, photo: null } : r} pending={r === "loading"} eager />;
}

/** One real puff of mist across the photograph. */
function mist(cv: HTMLCanvasElement | null) {
  if (!cv || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const g = cv.getContext("2d"), box = cv.getBoundingClientRect();
  if (!g || !box.width) return;
  cv.width = box.width; cv.height = box.height;
  const s = Math.min(box.width, box.height);
  const drops = Array.from({ length: 170 }, () => { const a = -0.35 + Math.random() * 0.7, v = (0.25 + Math.random() * 1.15) * s; return { vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: 1 + Math.random() * 3.4, born: Math.random() * 0.22, o: 0.25 + Math.random() * 0.6 }; });
  const start = performance.now();
  const draw = (t: number) => {
    const s2 = (t - start) / 1000;
    g.clearRect(0, 0, cv.width, cv.height);
    for (const d of drops) {
      const age = s2 - d.born;
      if (age <= 0 || age > 1.1) continue;
      const k = 1 - Math.exp(-3 * age); // air slows the droplets down
      g.globalAlpha = d.o * (1 - age / 1.1);
      g.fillStyle = "#fff8f0";
      g.beginPath(); g.arc(box.width * 0.5 + d.vx * k * 0.5, box.height * 0.34 + d.vy * k * 0.5 + 30 * age * age, d.r * (1 + age), 0, 7); g.fill();
    }
    if (s2 < 1.4) requestAnimationFrame(draw); else g.clearRect(0, 0, cv.width, cv.height);
  };
  requestAnimationFrame(draw);
}

function Adding({ onPhoto }: { onPhoto: (p: Period) => void }) {
  const [p, setP] = useState<Period>("night");
  const r = useRecord(DEMO[p].ref);
  const moods = typeof r === "string" ? [] : moodsOf(r).slice(0, 4);
  return (
    <>
      <p>Search by name or house. The photo and notes arrive by themselves, and Flacon files each bottle by when to wear it. Try one.</p>
      <div className="wtry" role="group" aria-label="Try adding a bottle">{PERIODS.map((k) => <button key={k} aria-pressed={p === k} onClick={() => { setP(k); onPhoto(k); }}>{DEMO[k].name}</button>)}</div>
      <p className="wfiled" aria-live="polite">{moods.length ? <>Filed under {moods.map((m, n) => <span key={p + m} style={{ animationDelay: `${n * 110}ms` }}>{MOODS[m].label}<small>{MOODS[m].gloss}</small></span>)}</> : r === "failed" ? "The library is resting. Yours will file itself the same way." : "Reading its notes…"}</p>
    </>
  );
}

const clock = (h: number) => new Intl.DateTimeFormat(undefined, { hour: "numeric" }).format(new Date(2026, 0, 1, h));
const SAY: Record<Period, string> = { morning: "Wear this morning", afternoon: "Wear this afternoon", evening: "Wear this evening", night: "Wear tonight" };
function Wearing({ hour, setHour }: { hour: number; setHour: (h: number) => void }) {
  const p = periodOf(new Date(2026, 0, 1, hour));
  return (
    <>
      <p>Open Flacon and it has already chosen, from your own bottles, for this hour. Drag through a day and watch it change its mind.</p>
      <label className="wtime"><span><b>{clock(hour)}</b><em>{SAY[p]}: {DEMO[p].name}</em></span>
        <input type="range" min={0} max={23} step={1} value={(hour + 19) % 24} aria-valuetext={`${clock(hour)}, ${SAY[p]}: ${DEMO[p].name}`} aria-label="Time of day" onChange={(e) => setHour((Number(e.target.value) + 5) % 24)} />
      </label>
    </>
  );
}

const MORE = [["Coveted", "Keep the ones you are dreaming about."], ["Kindred", "Meet scents chosen for your taste."], ["Collections", "See what others own. Yours stays private until you share it."], ["Events", "Find people to smell things with, in public places."]] as const;

export function Welcome({ onDone, last }: { onDone: () => void; last: string }) {
  const [step, setStep] = useState(0);
  const [hour, setHour] = useState(() => new Date().getHours());
  const [tried, setTried] = useState<Period>("night");
  const canvas = useRef<HTMLCanvasElement>(null);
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
  const spray = () => { mist(canvas.current); go(1); };

  return (
    <main className="welcome" data-light={shown}
      onTouchStart={(e) => { touch.current = e.target instanceof HTMLInputElement || e.touches.length > 1 ? null : { x: e.touches[0].clientX, y: e.touches[0].clientY }; }}
      onTouchEnd={(e) => { const t = touch.current, end = e.changedTouches[0]; touch.current = null; if (!t) return; const dx = end.clientX - t.x; if (Math.abs(dx) > 60 && Math.abs(dx) > 2 * Math.abs(end.clientY - t.y)) { if (dx > 0) go(step - 1); else if (step < STEPS.length - 1) go(step + 1); } }}>
      <div className="wphoto" aria-hidden="true">
        {PERIODS.map((p) => <div key={p} data-on={p === shown || undefined}><Photo id={p} /></div>)}
        <i className="wlight" /><canvas ref={canvas} />
      </div>
      <div className="wsay">
        <header><span className="mark">Flacon</span><button className="link" onClick={finish}>Skip</button></header>
        <section key={step} aria-label={`${STEPS[step][0]}, ${step + 1} of ${STEPS.length}`}>
          {step > 0 && <p className="wstage">{STEPS[step][0]}</p>}
          <h1 ref={head} tabIndex={-1}>{step === 0 ? "Welcome. Let’s find out what you’re wearing." : STEPS[step][1]}</h1>
          {step === 0 && <p>Flacon keeps your fragrances in one place and tells you which to reach for, morning to midnight. Like any good perfume, it opens up in a few moments.</p>}
          {step === 1 && <Adding onPhoto={setTried} />}
          {step === 2 && <Wearing hour={hour} setHour={setHour} />}
          {step === 3 && <><p>What lingers, once your cabinet is yours.</p><dl className="wmore">{MORE.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl></>}
          <div className="actions">
            {step === 0 ? <button className="btn" onClick={spray}>Spray to begin</button> : <><button className="btn" onClick={() => go(step + 1)}>{step === 3 ? last : "Next"}</button><button className="link" onClick={() => go(step - 1)}>Back</button></>}
          </div>
        </section>
        <nav aria-label="Introduction"><ol>{STEPS.map(([name], n) => <li key={name}><button aria-current={n === step ? "step" : undefined} data-past={n < step || undefined} onClick={() => go(n)}>{name}</button></li>)}</ol></nav>
      </div>
    </main>
  );
}
