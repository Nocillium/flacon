"use client";
import Link from "next/link";
import { useState } from "react";
import { dayKey, lastWorn, monthGrid, monthKey, tally, wornDays } from "@/lib/days";
import { normalize } from "@/lib/text";
import type { Item, Worn } from "@/lib/types";
import { Bottle, Modal, NO_NOTES } from "./parts";
import { Toast } from "./dialogs";
import { useFlacon } from "./store";

/** Which weekday the viewer's calendar starts on, as their own locale has it. 1 = Monday ... 7 = Sunday. */
function firstDay() {
  try {
    const l = new Intl.Locale(navigator.language) as Intl.Locale & { getWeekInfo?: () => { firstDay: number }; weekInfo?: { firstDay: number } };
    return l.getWeekInfo?.().firstDay ?? l.weekInfo?.firstDay ?? 7;
  } catch { return 7; }
}
const longDay = (d: Date) => d.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });
const fromKey = (k: string) => { const [y, m, d] = k.split("-").map(Number); return new Date(y, m - 1, d); };

/** The bottle a worn day points at; a label if it has since left the cabinet. */
function useScent() {
  const { cabinet } = useFlacon();
  return (w: Pick<Worn, "ref" | "name" | "house">) => cabinet.items.find((i) => i.id === w.ref && !i.removed) ?? { name: w.name, house: w.house, notes: NO_NOTES, photo: null };
}

export function CalendarView() {
  const { cabinet } = useFlacon();
  const today = new Date();
  const [shown, setShown] = useState({ y: today.getFullYear(), m: today.getMonth() });
  const [open, setOpen] = useState<string | null>(null);
  const scent = useScent();
  const days = wornDays(cabinet.worn);
  const grid = monthGrid(shown.y, shown.m, firstDay());
  const now = dayKey(today);
  const move = (by: number) => setShown(({ y, m }) => ({ y: m + by < 0 ? y - 1 : m + by > 11 ? y + 1 : y, m: (m + by + 12) % 12 }));
  const atToday = shown.y === today.getFullYear() && shown.m === today.getMonth();
  const month = monthKey(shown.y, shown.m);
  const top = tally(cabinet.worn, month);
  const logged = top.reduce((n, t) => n + t.days, 0);
  const title = new Date(shown.y, shown.m, 1).toLocaleDateString(undefined, { month: "long", year: "numeric" });
  // 1 January 2024 was a Monday, so day n of that week is weekday n.
  const weekdays = grid[0].map((_, i) => new Date(2024, 0, ((firstDay() - 1 + i) % 7) + 1).toLocaleDateString(undefined, { weekday: "short" }));

  return (
    <>
      <div className="pagehead">
        <h1>Calendar</h1>
        <p>Your fragrance of the day. Tap a day to say what you wore.</p>
      </div>
      <div className="calhead">
        <h2>{title}</h2>
        <div className="calnav">
          <button className="btn small ghost" onClick={() => move(-1)} aria-label="Previous month">‹</button>
          {!atToday && <button className="btn small ghost" onClick={() => setShown({ y: today.getFullYear(), m: today.getMonth() })}>Today</button>}
          <button className="btn small ghost" onClick={() => move(1)} aria-label="Next month" disabled={atToday}>›</button>
        </div>
      </div>
      <table className="cal">
        <thead><tr>{weekdays.map((w) => <th key={w} scope="col">{w}</th>)}</tr></thead>
        <tbody>
          {grid.map((week, n) => (
            <tr key={n}>
              {week.map((d, i) => {
                if (!d) return <td key={i} />;
                const k = dayKey(d), w = days.get(k), future = k > now;
                return (
                  <td key={i}>
                    <button className="calday" data-today={k === now || undefined} data-worn={!!w || undefined} disabled={future} onClick={() => setOpen(k)}
                      aria-label={`${longDay(d)}${w ? `, ${w.name}` : ""}`}>
                      <span className="num">{d.getDate()}</span>
                      {w && <><span className="thumb"><Bottle scent={scent(w)} /></span><span className="calname">{w.name}</span></>}
                    </button>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      {logged > 0 ? (
        <section className="calsum" aria-label="This month">
          <h2 className="sub">Most worn in {new Date(shown.y, shown.m, 1).toLocaleDateString(undefined, { month: "long" })}</h2>
          <p className="muted">{logged} {logged === 1 ? "day" : "days"} written down, {top.length} {top.length === 1 ? "fragrance" : "different fragrances"}.</p>
          <ol className="tally">
            {top.slice(0, 5).map((t) => (
              <li key={t.ref}><span className="thumb"><Bottle scent={scent(t)} /></span><span><b>{t.name}</b><small>{t.house}</small></span><span className="count">{t.days} {t.days === 1 ? "day" : "days"}</span></li>
            ))}
          </ol>
        </section>
      ) : <p className="muted calempty">Nothing written down for this month yet.</p>}
      {open && <DayDialog day={open} onClose={() => setOpen(null)} />}
    </>
  );
}

function DayDialog({ day, onClose }: { day: string; onClose: () => void }) {
  const { cabinet, items, wear } = useFlacon();
  const held = wornDays(cabinet.worn).get(day);
  const [pick, setPick] = useState<string | null>(held?.ref ?? null);
  const [note, setNote] = useState(held?.note ?? "");
  const [q, setQ] = useState("");
  const last = lastWorn(cabinet.worn);
  const mine = items.filter((i) => i.shelf === "cabinet");
  const words = normalize(q);
  const shown = mine.filter((i) => normalize(`${i.name} ${i.house}`).includes(words))
    .sort((a, b) => (b.id === held?.ref ? 1 : 0) - (a.id === held?.ref ? 1 : 0) || (last.get(b.id) ?? "").localeCompare(last.get(a.id) ?? "") || a.name.localeCompare(b.name));
  const gone = held && !mine.some((i) => i.id === held.ref) ? held : null; // worn then, no longer in the cabinet
  const chosen: Pick<Item, "id" | "name" | "house"> | null = pick === null ? null : mine.find((i) => i.id === pick) ?? (gone && pick === gone.ref ? { id: gone.ref, name: gone.name, house: gone.house } : null);
  const save = () => { wear(day, chosen, note); onClose(); };

  return (
    <Modal label={longDay(fromKey(day))} onClose={onClose}>
      <h2>{longDay(fromKey(day))}</h2>
      <p className="muted">{day === dayKey(new Date()) ? "What are you wearing today?" : "What did you wear?"}</p>
      {mine.length === 0 && !gone ? (
        <p className="gap">Your Cabinet is empty. <Link href="/" onClick={onClose}>Add the bottles you own</Link> and they will appear here.</p>
      ) : (
        <form onSubmit={(e) => { e.preventDefault(); save(); }}>
          {mine.length > 6 && <input type="search" className="dayfind" aria-label="Find a bottle" placeholder="Find a bottle" value={q} onChange={(e) => setQ(e.target.value)} />}
          <div className="daypick" role="radiogroup" aria-label="Fragrance">
            {gone && <DayOption scent={gone} on={pick === gone.ref} onPick={() => setPick(gone.ref)} sub="No longer in your Cabinet" />}
            {shown.map((i) => <DayOption key={i.id} scent={i} on={pick === i.id} onPick={() => setPick(i.id)} sub={last.get(i.id) ? `Last worn ${fromKey(last.get(i.id)!).toLocaleDateString(undefined, { day: "numeric", month: "short" })}` : "Not worn yet"} />)}
            {shown.length === 0 && <p className="muted">No bottle called “{q}”.</p>}
          </div>
          <label className="field"><span>Note (optional)</span><input value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} placeholder="Where you went, compliments, the weather" /></label>
          <div className="actions">
            <button className="btn" disabled={!chosen}>Save</button>
            {held && <button type="button" className="link danger" onClick={() => { wear(day, null); onClose(); }}>Clear this day</button>}
            <button type="button" className="link" onClick={onClose}>Cancel</button>
          </div>
        </form>
      )}
      <Toast />
    </Modal>
  );
}

function DayOption({ scent, on, onPick, sub }: { scent: { name: string; house: string; notes?: Item["notes"]; photo?: Item["photo"] }; on: boolean; onPick: () => void; sub: string }) {
  return (
    <button type="button" role="radio" aria-checked={on} className="dayopt" onClick={onPick}>
      <span className="thumb"><Bottle scent={{ notes: NO_NOTES, photo: null, ...scent }} /></span>
      <span><b>{scent.name}</b><small>{scent.house} · {sub}</small></span>
    </button>
  );
}

/** "Wearing it today" for one bottle, wherever it is shown. */
export function WearToday({ item, className = "btn ghost" }: { item: Item; className?: string }) {
  const { cabinet, wear, say } = useFlacon();
  const today = dayKey(new Date());
  const held = wornDays(cabinet.worn).get(today);
  if (held?.ref === item.id) return <p className="worntoday">Your fragrance of the day. <Link href="/calendar">See your calendar</Link></p>;
  return (
    <button className={className} onClick={() => {
      wear(today, item);
      say(held ? `Today is now ${item.name}, instead of ${held.name}.` : `${item.name} is your fragrance of the day.`, () => wear(today, held ? { id: held.ref, name: held.name, house: held.house } : null, held?.note));
    }}>Wearing it today</button>
  );
}
