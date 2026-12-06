"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Device, type User } from "@/lib/device";
import { merge } from "@/lib/merge";
import { MOODS, moodsOf } from "@/lib/scent";
import { CabinetSchema, EMPTY, type Cabinet, type Fragrance, type Item, type Photo, type Profile, type Worn } from "@/lib/types";

type Toast = { text: string; undo?: () => void; id: number };
export type Account = { available: boolean; user: User | null; state: "idle" | "saving" | "saved" | "error" };

type Ctx = {
  ready: boolean;
  cabinet: Cabinet;
  items: Item[];
  account: Account;
  waiting: number; // fragrances on this device that belong to no account yet
  toast: Toast | null;
  dismiss: () => void;
  say: (text: string, undo?: () => void) => void;
  find: (id: string) => Item | undefined;
  add: (f: Fragrance, shelf: Item["shelf"]) => void;
  patch: (id: string, change: Partial<Item>) => void;
  remove: (id: string) => void;
  /** What was worn on a day ("2026-12-06"). null clears the day. */
  wear: (day: string, item: Pick<Item, "id" | "name" | "house"> | null, note?: string) => void;
  saveProfile: (p: Omit<Profile, "updatedAt">) => void;
  signIn: () => Promise<void>;
  signOut: (evenIfUnsaved?: boolean) => Promise<"done" | "unsaved">;
  deleteAccount: () => Promise<void>;
  adopt: (yes: boolean) => void;
};
const C = createContext<Ctx | null>(null);
export const useFlacon = () => useContext(C)!;

class ApiError extends Error { constructor(message: string, readonly status: number) { super(message); } }
async function api(path: string, init?: RequestInit) {
  const res = await fetch(path, { ...init, headers: { "content-type": "application/json", ...init?.headers } });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(body?.error ?? "Something went wrong. Try again.", res.status);
  return body;
}
const live = (c: Cabinet) => c.items.filter((i) => !i.removed).length;

export function FlaconProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [cabinet, setCabinet] = useState<Cabinet>(EMPTY);
  const [account, setAccount] = useState<Account>({ available: false, user: null, state: "idle" });
  const [waiting, setWaiting] = useState(0);
  const [toast, setToast] = useState<Toast | null>(null);
  const now = useRef<Cabinet>(EMPTY); // latest value, readable from callbacks
  const owner = useRef<User | null>(null);
  const device = useRef<Device>(null as unknown as Device);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const leaving = useRef(false);

  const say = useCallback((text: string, undo?: () => void) => setToast({ text, undo, id: Date.now() }), []);
  const dismiss = useCallback(() => setToast(null), []);

  const apply = useCallback((next: Cabinet, changed = false): boolean => {
    const id = owner.current?.id ?? null;
    if (leaving.current) return false;
    // Another tab may have signed in or out a moment ago; this tab must not write into the wrong drawer.
    if ((device.current.owner()?.id ?? null) !== id) { leaving.current = true; location.reload(); return false; }
    now.current = next;
    setCabinet(next);
    try { if (changed && id) device.current.setDirty(id, true); device.current.write(id, next); }
    catch { say(id ? "This browser is out of space. Your change will be kept once it reaches your account." : "This browser is out of space, so the last change was not saved. Removing a few uploaded photos will help."); }
    return true;
  }, [say]);

  const show = useCallback((u: User | null) => {
    clearTimeout(timer.current);
    owner.current = u;
    now.current = device.current.read(u?.id ?? null);
    setCabinet(now.current);
    setWaiting(0);
    setAccount((a) => ({ ...a, user: u, state: "idle" }));
  }, []);

  const recheck = useRef<() => Promise<void>>(async () => {});
  const sync = useCallback(async (): Promise<Cabinet | null> => {
    const u = owner.current;
    if (!u || leaving.current) return null;
    const sent = now.current;
    setAccount((a) => ({ ...a, state: "saving" }));
    try {
      const remote = CabinetSchema.parse(await api("/api/cabinet", { method: "POST", body: JSON.stringify(sent), headers: { "x-flacon-user": u.id } }));
      if (owner.current?.id !== u.id) return null; // someone else is here now
      const settled = now.current === sent; // edits made while the request was in flight still need sending
      if (!apply(merge(now.current, remote))) return null;
      if (settled) device.current.setDirty(u.id, false);
      setAccount((a) => ({ ...a, state: settled ? "saved" : "saving" }));
      return remote;
    } catch (e) {
      if (owner.current?.id !== u.id) return null;
      setAccount((a) => ({ ...a, state: "error" }));
      if (e instanceof ApiError && (e.status === 401 || e.status === 409)) await recheck.current();
      return null;
    }
  }, [apply]);

  const commit = useCallback((next: Cabinet) => {
    if (!apply(next, true)) return;
    clearTimeout(timer.current);
    timer.current = setTimeout(sync, 1200);
  }, [apply, sync]);

  /** After signing in: bring along what was added on this device beforehand. */
  const bringAlong = useCallback(async (u: User, hadBefore: boolean) => {
    const d = device.current, loose = d.read(null);
    if (!live(loose) && !loose.profile && !loose.worn.length) return;
    if (!hadBefore) {
      // A new account starts from this device's list.
      if (apply(merge(now.current, loose), true) && (await sync()) && owner.current?.id === u.id) d.clearAnonymous();
    } else if (live(loose) && !d.leftOut(u.id)) setWaiting(live(loose));
  }, [apply, sync]);

  const adopt = useCallback((yes: boolean) => {
    const u = owner.current, d = device.current;
    setWaiting(0);
    if (!u) return;
    if (!yes) { d.leaveOut(u.id); return; }
    const loose = d.read(null);
    if (!apply(merge(now.current, { items: loose.items, profile: null, worn: loose.worn }), true)) return;
    sync().then((ok) => { if (ok && owner.current?.id === u.id) { d.clearAnonymous(); say("Added to your account."); } });
  }, [apply, say, sync]);

  /** Match this page to who the server says is signed in. */
  const settle = useCallback(async () => {
    const me = (await api("/api/me")) as { available: boolean; user: User | null };
    setAccount((a) => ({ ...a, available: me.available }));
    if (!me.available || leaving.current) return; // sign-in being unavailable is not the same as being signed out
    const was = owner.current;
    if (me.user) {
      if (was?.id !== me.user.id) {
        if (was) device.current.setAside(was.id);
        device.current.setOwner(me.user);
        show(me.user);
      }
      const had = live(now.current) > 0 || now.current.profile !== null;
      // Send our own copy up, then look at what the account holds without it.
      const remote = await sync();
      if (remote && owner.current?.id === me.user.id) await bringAlong(me.user, had || remote.items.length > 0 || remote.profile !== null);
    } else if (was) {
      device.current.setAside(was.id);
      show(null);
      say("You were signed out. Sign in again to see your list.");
    }
  }, [bringAlong, say, show, sync]);

  useEffect(() => {
    let checking = false; // a check can itself fail to save; that must not start another check
    const check = async () => { if (checking) return; checking = true; try { await settle(); } catch { /* offline: keep what is shown */ } finally { checking = false; } };
    recheck.current = check;
    device.current ??= new Device(localStorage);
    show(device.current.owner());
    const known = owner.current !== null || now.current.profile !== null;
    // A newcomer sees the welcome at once; whether they are signed in can be learned behind it.
    if (known || document.documentElement.dataset.first) setReady(true);
    // A first visit waits briefly to learn whether someone is already signed in, so they are not asked to start over.
    const slow = setTimeout(() => setReady(true), 6000);
    check().finally(() => { clearTimeout(slow); setReady(true); });

    const url = new URL(location.href);
    if (url.searchParams.has("signin")) say("Google sign-in did not finish. Try again.");
    if (url.searchParams.has("deleted")) say("Your account and saved list were deleted.");
    if (url.search) history.replaceState(history.state, "", url.pathname);

    const onStorage = (e: StorageEvent) => {
      if (Device.isOwnerKey(e.key)) { leaving.current = true; location.reload(); }
      else if (Device.isDrawer(e.key, owner.current?.id ?? null) && e.newValue) { now.current = device.current.read(owner.current?.id ?? null); setCabinet(now.current); }
    };
    const onSee = () => { if (document.visibilityState === "visible") { if (owner.current) sync(); } else if (owner.current && device.current.dirty(owner.current.id)) sync(); };
    addEventListener("storage", onStorage);
    document.addEventListener("visibilitychange", onSee);
    return () => { clearTimeout(slow); removeEventListener("storage", onStorage); document.removeEventListener("visibilitychange", onSee); };
  }, [say, settle, show, sync]);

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
    const old = (i: Item) => !/^(scento|own|obf|fragella)-/.test(i.id) && !!i.photo?.credit?.startsWith("Open Beauty Facts");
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

  const wear = useCallback((day: string, item: Pick<Item, "id" | "name" | "house"> | null, note?: string) => {
    const c = now.current, text = note?.trim().slice(0, 200);
    const w: Worn = item ? { day, ref: item.id, name: item.name, house: item.house, ...(text ? { note: text } : {}), updatedAt: Date.now() } : { day, ref: "", name: "", house: "", updatedAt: Date.now() };
    commit({ ...c, worn: [...c.worn.filter((x) => x.day !== day), w].sort((x, y) => (x.day < y.day ? -1 : 1)) });
  }, [commit]);

  const saveProfile = useCallback((p: Omit<Profile, "updatedAt">) => commit({ ...now.current, profile: { ...p, updatedAt: Date.now() } }), [commit]);

  const signIn = useCallback(async () => {
    const r = await api("/api/auth/sign-in/social", { method: "POST", body: JSON.stringify({ provider: "google", callbackURL: location.pathname, errorCallbackURL: "/?signin=failed" }) });
    location.assign(r.url);
  }, []);

  const signOut = useCallback(async (evenIfUnsaved = false) => {
    const u = owner.current;
    if (!u) return "done" as const;
    clearTimeout(timer.current);
    if (!evenIfUnsaved && device.current.dirty(u.id)) {
      await sync();
      if (owner.current?.id !== u.id) return "done" as const;
      if (device.current.dirty(u.id)) return "unsaved" as const;
    }
    await api("/api/auth/sign-out", { method: "POST", body: "{}" });
    leaving.current = true;
    device.current.forget(u.id);
    location.assign("/");
    return "done" as const;
  }, [sync]);

  const deleteAccount = useCallback(async () => {
    const u = owner.current;
    if (!u) return;
    clearTimeout(timer.current);
    // Make sure the account about to be deleted is the one on this page.
    const me = await api("/api/me");
    if (me.user?.id !== u.id) { await recheck.current(); throw new Error("A different account is signed in now. Nothing was deleted."); }
    await api("/api/auth/delete-user", { method: "POST", body: "{}" });
    leaving.current = true;
    device.current.forget(u.id);
    location.assign("/?deleted=1");
  }, []);

  const items = useMemo(() => cabinet.items.filter((i) => !i.removed).sort((a, b) => b.addedAt - a.addedAt), [cabinet]);
  return (
    <C.Provider value={{ ready, cabinet, items, account, waiting, toast, dismiss, say, find, add, patch, remove, wear, saveProfile, signIn, signOut, deleteAccount, adopt }}>
      {children}
    </C.Provider>
  );
}
