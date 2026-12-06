import Link from "next/link";
export const metadata = { title: "Privacy" };
export default function Page() {
  return (
    <div className="narrow prose">
      <div className="pagehead"><h1>Privacy</h1><p>What Flacon keeps, why, and how to remove it.</p></div>
      <h2>Without an account</h2>
      <p>Your fragrances, ratings, photos, calendar and preferences are saved only in this browser.</p>
      <h2>With Google sign-in</h2>
      <p>Google tells us your name, email address and an account number. We keep those, together with your list, so it opens on any device. We never see your Google password, we do not keep your Google picture or access tokens, and we cannot see anything else in your Google account.</p>
      <p>One cookie keeps you signed in, and short-lived ones protect the sign-in itself. Flacon sets no advertising or tracking cookies.</p>
      <h2>Collections</h2>
      <p>Your collection is private unless you turn on sharing. When it is on, anyone signed in to Flacon can see your chosen name, your handle and the fragrances you own, with their notes and categories. Your wishlist and ratings have their own switches, and you can leave out any fragrance. Your Google name, email, taste answers, uploaded photos, pasted photo links, your calendar of what you wore and anything you write under “Dupe of” are never shown to others.</p>
      <p>We store your name and handle, sharing choices, likes, comments, people you block, and reports. People who can see a collection can see the comments on it and how many likes it has, and its owner also sees who liked it. Turning sharing off hides your collection straight away, but we cannot recall what someone already saw or copied. The site owner can read comments and reports, and knows which account sent a report.</p>
      <h2>Events</h2>
      <p>An event you host shows your name and handle, its title, place, time and details to people who are signed in and have confirmed they are 18. If you say you are going, the host sees your name and handle and everyone else sees only a number. Flacon does not ask for or store your device’s location. The map link opens OpenStreetMap with the venue you tapped. Events are removed some time after 90 days have passed, and at once if you delete your account.</p>
      <h2>Who else is involved</h2>
      <p>Searches, and the names and tastes used for suggestions, are passed to Scento, Open Beauty Facts and Wikimedia Commons without your name or email. Your browser loads photos directly from the sites that host them, so those sites see your IP address, as any website does. Vercel hosts the site and keeps ordinary request logs. Neon hosts the database. The site owner can read what is stored there.</p>
      <h2>Removing your data</h2>
      <p>“Delete account” on your Profile permanently removes your name, email, saved list, calendar, shared collection, likes and comments from the database. The wording of a reported comment is removed with the account of the person who wrote it. Copies in the database provider’s short-term recovery history expire on its own schedule. You can also remove Flacon in your Google account settings.</p>
      <p>Flacon does not sell data or use it for advertising. Questions? <a href="https://github.com/Nocillium/flacon/issues" target="_blank" rel="noreferrer">Ask on GitHub</a>. Posts there are public, so leave out personal details.</p>
      <p><Link href="/">Back to Flacon</Link></p>
    </div>
  );
}
