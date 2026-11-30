"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { merge } from "@/lib/merge";
import { MOODS, moodsOf } from "@/lib/scent";
import { CabinetSchema, EMPTY, type Cabinet, type Fragrance, type Item, type Photo, type Profile } from "@/lib/types";

const KEY = "flacon.cabinet.v1";
type Toast = { text: string; undo?: () => void; id: number };
export type Vault = { available: boolean; linked: boolean; state: "idle" | "saving" | "saved" | "error" };

type Ctx = {
  ready: boolean;
  cabinet: Cabinet;
  items: Item[];
  vault: Vault;
  toast: Toast | null;
  dismiss: () => void;
  say: (text: string, undo?: () => void) => void;
  find: (id: string) => Item | undefined;
  add: (f: Fragrance, shelf: Item["shelf"]) => void;
  patch: (id: string, change: Partial<Item>) => void;
  remove: (id: string) => void;
  saveProfile: (p: Omit<Profile, "updatedAt">) => void;
  startBackup: () => Promise<string>;
  openBackup: (key: string) => Promise<void>;
  unlink: () => Promise<void>;
};
const C = createContext<Ctx | null>(null);
export const useFlacon = () => useContext(C)!;

function load(): Cabinet {
  try {
    const parsed = CabinetSchema.safeParse(JSON.parse(localStorage.getItem(KEY) ?? "null"));
    return parsed.success ? parsed.data : EMPTY;
  } catch { return EMPTY; }
}

async function api(path: string, init?: RequestInit) {
  const res = await fetch(path, { ...init, headers: { "content-type": "application/json" } });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error ?? "Something went wrong. Try again.");
  return body;
}

export function FlaconProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [cabinet, setCabinet] = useState<Cabinet>(EMPTY);
  const [vault, setVault] = useState<Vault>({ available: false, linked: false, state: "idle" });
  const [toast, setToast] = useState<Toast | null>(null);
  const now = useRef<Cabinet>(EMPTY); // latest value, readable from callbacks
  const linked = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const say = useCallback((text: string, undo?: () => void) => setToast({ text, undo, id: Date.now() }), []);
  const dismiss = useCallback(() => setToast(null), []);

  const apply = useCallback((next: Cabinet) => {
    now.current = next;
    setCabinet(next);
    try { localStorage.setItem(KEY, JSON.stringify(next)); }
    catch { say("This browser is out of space, so the last change was not saved. Removing a few uploaded photos will help."); }
  }, [say]);

  const sync = useCallback(async () => {
    if (!linked.current) return;
    setVault((v) => ({ ...v, state: "saving" }));
    try {
      const remote = CabinetSchema.parse(await api("/api/cabinet", { method: "POST", body: JSON.stringify(now.current) }));
      apply(merge(now.current, remote)); // edits made while the request was in flight survive
      setVault((v) => ({ ...v, state: "saved" }));
    } catch { setVault((v) => ({ ...v, state: "error" })); }
  }, [apply]);

  const commit = useCallback((next: Cabinet) => {
    apply(next);
    clearTimeout(timer.current);
    timer.current = setTimeout(sync, 1200);
  }, [apply, sync]);

  useEffect(() => {
    now.current = load();
    setCabinet(now.current);
    setReady(true);
    api("/api/vault").then((v) => {
      linked.current = v.available && v.linked;
      setVault({ available: v.available, linked: linked.current, state: "idle" });
      sync();
    }).catch(() => {});
    const onStorage = (e: StorageEvent) => { if (e.key === KEY) { now.current = load(); setCabinet(now.current); } };
    const onFocus = () => { if (document.visibilityState === "visible") sync(); };
    addEventListener("storage", onStorage);
    document.addEventListener("visibilitychange", onFocus);
    return () => { removeEventListener("storage", onStorage); document.removeEventListener("visibilitychange", onFocus); };
  }, [sync]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 6000);
    return () => clearTimeout(t);
  }, [toast]);

  const find = useCallback((id: string) => now.current.items.find((i) => i.id === id && !i.removed), []);

  const put = useCallback((item: Item) => {
    const c = now.current;
    commit({ ...c, items: [...c.items.filter((i) => i.id !== item.id), item] });
  }, [commit]);

  const patch = useCallback((id: string, change: Partial<Item>) => {
    const i = find(id);
    if (i) put({ ...i, ...change, updatedAt: Date.now() });
  }, [find, put]);

  const add = useCallback((f: Fragrance, shelf: Item["shelf"]) => {
    const t = Date.now();
    const held = find(f.id);
    put(held ? { ...held, shelf, updatedAt: t } : { ...f, shelf, moods: null, rating: 0, addedAt: t, updatedAt: t, removed: false });
    const filed = moodsOf(held ?? f).map((m) => MOODS[m].label).join(", ");
    say(`${f.name} is ${shelf === "cabinet" ? "in your Cabinet" : "on your Coveted list"}${filed ? `, filed under ${filed}` : ". Add its notes to file it"}.`);
    if (!f.photo && !held && f.house) {
      api(`/api/fragrance?${new URLSearchParams({ name: f.name, house: f.house })}`)
        .then(({ photo }: { photo: Photo | null }) => { if (photo && find(f.id)?.photo === null) patch(f.id, { photo }); })
        .catch(() => {});
    }
  }, [find, patch, put, say]);

  // Fill in photos that were missing when a scent was added, one at a time, once per visit.
  const tried = useRef(new Set<string>());
  useEffect(() => {
    if (!ready) return;
    const old = (i: Item) => !/^(scento|own)-/.test(i.id) && !!i.photo?.credit?.startsWith("Open Beauty Facts");
    let stop = false;
    (async () => {
      for (const i of [...now.current.items]) {
        if (stop) return;
        if (i.removed || i.noPhoto || !i.house || tried.current.has(i.id) || (i.photo && !old(i))) continue;
        tried.current.add(i.id);
        try {
          const { photo } = await api(`/api/fragrance?${new URLSearchParams({ name: i.name, house: i.house })}`);
          const cur = find(i.id);
          if (photo && cur && !cur.noPhoto && cur.photo?.src === i.photo?.src && photo.src !== i.photo?.src) patch(i.id, { photo });
        } catch { /* a later visit tries again */ }
      }
    })();
    return () => { stop = true; };
  }, [ready, find, patch]);

  const remove = useCallback((id: string) => {
    const i = find(id);
    if (!i) return;
    put({ ...i, photo: null, removed: true, updatedAt: Date.now() });
    say(`${i.name} removed.`, () => put({ ...i, updatedAt: Date.now() }));
  }, [find, put, say]);

  const saveProfile = useCallback((p: Omit<Profile, "updatedAt">) => commit({ ...now.current, profile: { ...p, updatedAt: Date.now() } }), [commit]);

  const link = useCallback(() => {
    linked.current = true;
    setVault({ available: true, linked: true, state: "idle" });
    return sync();
  }, [sync]);
  const startBackup = useCallback(async () => { const { key } = await api("/api/vault", { method: "POST" }); await link(); return key as string; }, [link]);
  const openBackup = useCallback(async (key: string) => { await api("/api/vault", { method: "PUT", body: JSON.stringify({ key }) }); await link(); }, [link]);
  const unlink = useCallback(async () => { await api("/api/vault", { method: "DELETE" }); linked.current = false; setVault((v) => ({ ...v, linked: false, state: "idle" })); }, []);

  const items = useMemo(() => cabinet.items.filter((i) => !i.removed).sort((a, b) => b.addedAt - a.addedAt), [cabinet]);
  return (
    <C.Provider value={{ ready, cabinet, items, vault, toast, dismiss, say, find, add, patch, remove, saveProfile, startBackup, openBackup, unlink }}>
      {children}
    </C.Provider>
  );
}
