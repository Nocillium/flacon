"use client";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { ACCORDS, accordsOf, topAccords } from "@/lib/scent";
import { dupeOf } from "@/lib/dupes";
import type { Fragrance, Notes, Photo } from "@/lib/types";

type Scent = { name: string; house: string; notes: Notes; photo: Photo | null };
export const NO_NOTES: Notes = { top: [], heart: [], base: [] };

/* ---------- live records: one request per scent, a few at a time, remembered for the visit ---------- */
const records = new Map<string, Promise<Fragrance>>();
let running = 0;
const queue: (() => void)[] = [];
async function slot<T>(job: () => Promise<T>): Promise<T> {
  if (running >= 4) await new Promise<void>((go) => queue.push(go)); // the finishing job hands its place over
  else running++;
  try { return await job(); } finally { const next = queue.shift(); if (next) next(); else running--; }
}
export function getRecord(ref: string): Promise<Fragrance> {
  let r = records.get(ref);
  if (!r) {
    r = slot(async () => {
      const res = await fetch(`/api/fragrance?ref=${encodeURIComponent(ref)}`);
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error ?? "We could not load that fragrance. Try again.");
      return body.fragrance as Fragrance;
    });
    records.set(ref, r);
    r.catch(() => records.delete(ref));
  }
  return r;
}
export function useRecord(ref: string): Fragrance | "loading" | "failed" {
  const [got, setGot] = useState<{ ref: string; v: Fragrance | "failed" } | null>(null);
  useEffect(() => {
    let on = true;
    getRecord(ref).then((v) => on && setGot({ ref, v }), () => on && setGot({ ref, v: "failed" }));
    return () => { on = false; };
  }, [ref]);
  return got?.ref === ref ? got.v : "loading";
}

/** A styled scene fills its frame; a bottle cut-out or a personal photo sits whole on stone. With neither, the name is set as a label over the scent's own colours. */
export function Bottle({ scent, pending = false, eager = false }: { scent: Scent; pending?: boolean; eager?: boolean }) {
  const [broken, setBroken] = useState<string | null>(null);
  const src = scent.photo?.src;
  if (pending) return <span className="plate pending" />;
  if (src && broken !== src) {
    const scene = src.endsWith("/campaign");
    // eslint-disable-next-line @next/next/no-img-element
    return <span className={scene ? "plate scene" : "plate cut"}><img src={src} alt={`Bottle of ${scent.name}`} loading={eager ? "eager" : "lazy"} decoding="async" referrerPolicy="no-referrer" onError={() => setBroken(src)} /></span>;
  }
  const [a, b] = topAccords(accordsOf(scent.notes), 2);
  const c1 = a ? ACCORDS[a.key].color : "#5c7a72", c2 = b ? ACCORDS[b.key].color : "#27433d";
  return <span className="plate label" style={{ "--c1": c1, "--c2": c2 } as CSSProperties}><i><b>{scent.name}</b><small>{scent.house}</small></i></span>;
}

/** Set under the house wherever a scent is named. Nothing at all when it is not a dupe. */
export function Dupe({ scent }: { scent: { name: string; house: string; dupeOf?: string } }) {
  const of = dupeOf(scent);
  return of && <span className="dupe">Dupe of: <b>{of}</b></span>;
}

/** What the scent is made of, strongest first, drawn to scale. */
export function Accords({ notes }: { notes: Notes }) {
  const top = topAccords(accordsOf(notes), 5);
  if (!top.length) return null;
  return (
    <ul className="accords">
      {top.map((t) => <li key={t.key}><span>{ACCORDS[t.key].label}</span><i style={{ width: `${(t.share / top[0].share) * 100}%` }} /></li>)}
    </ul>
  );
}

export function Modal({ label, onClose, children, wide, full }: { label: string; onClose: () => void; children: ReactNode; wide?: boolean; full?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current; if (d && !d.open) { d.showModal(); d.querySelector<HTMLElement>("[data-focus]")?.focus(); } }, []);
  return (
    <dialog ref={ref} aria-label={label} className={full ? "modal full" : wide ? "modal wide" : "modal"} onClose={onClose} onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modalbody">
        <button className="x" onClick={onClose} aria-label="Close">
          <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true"><path d="M4 4l12 12M16 4 4 16" stroke="currentColor" strokeWidth="1.75" /></svg>
        </button>
        {children}
      </div>
    </dialog>
  );
}

/** Shrinks a picked image so cabinets stay small enough to store and sync. */
export async function shrink(file: File): Promise<string> {
  if (!file.type.startsWith("image/")) throw new Error("Choose an image file.");
  const bmp = await createImageBitmap(file).catch(() => { throw new Error("That image could not be read. Try a JPG, PNG or WebP."); });
  const k = Math.min(1, 440 / Math.max(bmp.width, bmp.height));
  const cv = document.createElement("canvas");
  cv.width = Math.max(1, Math.round(bmp.width * k));
  cv.height = Math.max(1, Math.round(bmp.height * k));
  const g = cv.getContext("2d")!;
  g.fillStyle = "#fff";
  g.fillRect(0, 0, cv.width, cv.height);
  g.drawImage(bmp, 0, 0, cv.width, cv.height);
  bmp.close();
  return cv.toDataURL("image/jpeg", 0.78);
}
