import { CabinetSchema, EMPTY, type Cabinet } from "./types";

/**
 * What this browser remembers. Every account has its own drawer and so does "nobody", so people who share a
 * device never see or overwrite each other's list.
 */
export type User = { id: string; name: string; email: string };
const BASE = "flacon.cabinet.v1", OWNER = "flacon.owner";
const drawer = (id: string | null) => (id ? `${BASE}:${id}` : BASE);

export class Device {
  constructor(private s: Pick<Storage, "getItem" | "setItem" | "removeItem">) {}
  private get(k: string) { try { return JSON.parse(this.s.getItem(k) ?? "null"); } catch { return null; } }

  static isOwnerKey = (k: string | null) => k === OWNER || k === null;
  static isDrawer = (k: string | null, id: string | null) => k === drawer(id);

  owner(): User | null {
    const o = this.get(OWNER);
    return o && typeof o.id === "string" && typeof o.name === "string" && typeof o.email === "string" ? o : null;
  }
  setOwner(u: User) { this.s.setItem(OWNER, JSON.stringify(u)); }
  read(id: string | null): Cabinet { const r = CabinetSchema.safeParse(this.get(drawer(id))); return r.success ? r.data : EMPTY; }
  write(id: string | null, c: Cabinet) { this.s.setItem(drawer(id), JSON.stringify(c)); }
  clearAnonymous() { this.s.removeItem(BASE); }

  dirty(id: string) { return this.s.getItem(`flacon.dirty:${id}`) !== null; }
  setDirty(id: string, on: boolean) { if (on) this.s.setItem(`flacon.dirty:${id}`, "1"); else this.s.removeItem(`flacon.dirty:${id}`); }
  leftOut(id: string) { return this.s.getItem(`flacon.left:${id}`) !== null; }
  leaveOut(id: string) { this.s.setItem(`flacon.left:${id}`, "1"); }

  /** Chosen sign-out or deletion: nothing of the account stays on the device. */
  forget(id: string) {
    this.s.removeItem(drawer(id));
    this.s.removeItem(`flacon.dirty:${id}`);
    this.s.removeItem(`flacon.left:${id}`);
    if (this.owner()?.id === id) this.s.removeItem(OWNER);
  }
  /** The session ended by itself. Changes not yet saved wait, out of sight, for the same person to return. */
  setAside(id: string) { if (this.dirty(id)) this.s.removeItem(OWNER); else this.forget(id); }
}
