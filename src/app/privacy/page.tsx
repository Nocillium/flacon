import Link from "next/link";
export const metadata = { title: "Privacy" };
export default function Page() {
  return (
    <div className="narrow prose">
      <div className="pagehead"><h1>Privacy</h1><p>What Flacon keeps, why, and how to remove it.</p></div>
      <h2>Without an account</h2>
      <p>Your fragrances, ratings, photos and preferences are saved only in this browser.</p>
      <h2>With Google sign-in</h2>
      <p>Google tells us your name, email address and an account number. We keep those, together with your list, so it opens on any device. We never see your Google password, we do not keep your Google picture or access tokens, and we cannot see anything else in your Google account.</p>
      <p>One cookie keeps you signed in, and short-lived ones protect the sign-in itself. Flacon sets no advertising or tracking cookies.</p>
      <h2>Who else is involved</h2>
      <p>Searches, and the names and tastes used for suggestions, are passed to Scento, Open Beauty Facts and Wikimedia Commons without your name or email. Your browser loads photos directly from the sites that host them, so those sites see your IP address, as any website does. Vercel hosts the site and keeps ordinary request logs. Neon hosts the database. The site owner can read what is stored there.</p>
      <h2>Removing your data</h2>
      <p>“Delete account” on your Profile permanently removes your name, email and saved list from the database. Copies in the database provider’s short-term recovery history expire on its own schedule. You can also remove Flacon in your Google account settings.</p>
      <p>Flacon does not sell data or use it for advertising. Questions? <a href="https://github.com/Nocillium/flacon/issues" target="_blank" rel="noreferrer">Ask on GitHub</a>. Posts there are public, so leave out personal details.</p>
      <p><Link href="/">Back to Flacon</Link></p>
    </div>
  );
}
