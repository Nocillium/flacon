"use client";
import Link from "next/link";
import { useState } from "react";
import { Modal } from "./parts";
import { useFlacon } from "./store";

export function GoogleButton() {
  const { signIn, say } = useFlacon();
  const [busy, setBusy] = useState(false);
  return (
    <button type="button" className="google" disabled={busy} onClick={() => { setBusy(true); signIn().catch((e: Error) => { say(e.message); setBusy(false); }); }}>
      <svg viewBox="0 0 18 18" width="18" height="18" aria-hidden="true">
        <path fill="#4285F4" d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92a8.78 8.78 0 0 0 2.68-6.62Z" />
        <path fill="#34A853" d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.8.54-1.84.86-3.04.86-2.34 0-4.32-1.58-5.03-3.7H.96v2.33A9 9 0 0 0 9 18Z" />
        <path fill="#FBBC05" d="M3.97 10.71a5.41 5.41 0 0 1 0-3.42V4.96H.96a9 9 0 0 0 0 8.08l3.01-2.33Z" />
        <path fill="#EA4335" d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.59A9 9 0 0 0 .96 4.96l3.01 2.33C4.68 5.16 6.66 3.58 9 3.58Z" />
      </svg>
      {busy ? "Opening Google…" : "Continue with Google"}
    </button>
  );
}

export function AccountPanel() {
  const { account, signOut, deleteAccount, say, items } = useFlacon();
  const [ask, setAsk] = useState<"unsaved" | "delete" | null>(null);
  const [busy, setBusy] = useState(false);
  const run = async (f: () => Promise<unknown>) => { setBusy(true); try { await f(); } catch (e) { say((e as Error).message); } finally { setBusy(false); } };
  const u = account.user;
  if (!u) return (
    <section className="narrow backup">
      <h2>Account</h2>
      {account.available ? (
        <>
          <p>Your list is saved only in this browser. Sign in to open it on any phone or computer.</p>
          <GoogleButton />
          <p className="muted small">We keep your name, email and list. <Link href="/privacy">Privacy</Link></p>
        </>
      ) : <p>Your list is saved in this browser on this device. <Link href="/privacy">Privacy</Link></p>}
    </section>
  );
  return (
    <section className="narrow backup">
      <h2>Account</h2>
      <p><b>{u.name}</b><br /><span className="muted">{u.email}</span></p>
      <p className="muted" role="status">{account.state === "error" ? "The last save did not go through. Your changes are kept on this device and will be tried again." : account.state === "saving" ? "Saving…" : "Saved to your account."}</p>
      <div className="actions">
        <button className="btn ghost" disabled={busy} onClick={() => run(async () => { if ((await signOut()) === "unsaved") setAsk("unsaved"); })}>Sign out</button>
        <button className="link danger" disabled={busy} onClick={() => setAsk("delete")}>Delete account</button>
        <Link className="link" href="/privacy">Privacy</Link>
      </div>
      {ask === "delete" && (
        <Modal label="Delete account" onClose={() => setAsk(null)}>
          <h2>Delete your account?</h2>
          <p>This permanently deletes your name, email, shared collection, likes, comments and {items.length === 1 ? "1 saved fragrance" : `${items.length} saved fragrances`} from every device. It cannot be undone.</p>
          <div className="actions"><button className="btn bad" disabled={busy} onClick={() => run(deleteAccount)}>{busy ? "Deleting…" : "Delete permanently"}</button><button className="link" data-focus onClick={() => setAsk(null)}>Keep my account</button></div>
        </Modal>
      )}
      {ask === "unsaved" && (
        <Modal label="Unsaved changes" onClose={() => setAsk(null)}>
          <h2>Some changes are not saved yet</h2>
          <p>They could not reach your account. Signing out now removes them from this device and they will be lost.</p>
          <div className="actions"><button className="btn" data-focus onClick={() => setAsk(null)}>Stay signed in</button><button className="link danger" disabled={busy} onClick={() => run(() => signOut(true))}>Sign out and lose them</button></div>
        </Modal>
      )}
    </section>
  );
}

/** Signing in to an account that already has a list, on a device that also has one: never mix them without asking. */
export function AdoptPrompt() {
  const { waiting, adopt, account } = useFlacon();
  if (!waiting || !account.user) return null;
  return (
    <aside className="adopt" aria-label="Fragrances on this device">
      <p>{waiting === 1 ? "1 fragrance was" : `${waiting} fragrances were`} added on this device before you signed in.</p>
      <div><button className="btn small" onClick={() => adopt(true)}>Add to my account</button><button className="link" onClick={() => adopt(false)}>Leave them out</button></div>
    </aside>
  );
}
