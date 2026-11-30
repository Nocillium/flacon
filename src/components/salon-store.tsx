"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Action, Me } from "@/lib/salon";
import { useFlacon } from "./store";

type Ctx = { me: Me | null; failed: boolean; ask: <T>(a: Action) => Promise<T>; setMe: (m: Me) => void; refresh: () => Promise<void> };
const C = createContext<Ctx | null>(null);
export const useSalon = () => useContext(C)!;

export function SalonProvider({ children }: { children: ReactNode }) {
  const { account } = useFlacon();
  const id = account.user?.id ?? null;
  const [got, setGot] = useState<{ id: string; me: Me } | null>(null);
  const [failed, setFailed] = useState(false);
  const current = useRef(id);
  current.current = id;

  const ask = useCallback(async <T,>(a: Action): Promise<T> => {
    const who = id ?? "";
    const res = await fetch("/api/salon", { method: "POST", headers: { "content-type": "application/json", "x-flacon-user": who }, body: JSON.stringify(a) })
      .catch(() => { throw new Error("You seem to be offline. Try again."); });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(body?.error ?? "Something went wrong. Try again.");
    if (current.current !== (id ?? null)) throw new Error("A different account is signed in now.");
    return body as T;
  }, [id]);
  const setMe = useCallback((me: Me) => { if (id) setGot({ id, me }); }, [id]);
  const refresh = useCallback(async () => {
    if (!id) return;
    try { setMe(await ask<Me>({ do: "me" })); setFailed(false); } catch { setFailed(true); }
  }, [ask, id, setMe]);
  useEffect(() => {
    refresh();
    const onSee = () => { if (document.visibilityState === "visible") refresh(); };
    document.addEventListener("visibilitychange", onSee);
    return () => document.removeEventListener("visibilitychange", onSee);
  }, [refresh]);

  const me = got && got.id === id ? got.me : null; // never show one account's state to another
  const value = useMemo(() => ({ me, failed, ask, setMe, refresh }), [me, failed, ask, setMe, refresh]);
  return <C.Provider value={value}>{children}</C.Provider>;
}
