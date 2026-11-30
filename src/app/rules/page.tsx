import Link from "next/link";
export const metadata = { title: "Community rules" };
export default function Page() {
  return (
    <div className="narrow prose">
      <div className="pagehead"><h1>Community rules</h1><p>Collections and Events are for enjoying each other’s fragrances.</p></div>
      <h2>Be decent</h2>
      <p>Talk about the fragrance, not the person. No harassment, threats, hate, sexual content or pressure to meet or chat privately.</p>
      <h2>Protect privacy</h2>
      <p>Do not post anyone’s real name, contact details, home address or whereabouts, including your own. The public venue of an event is the one exception. Do not pretend to be someone else: names can repeat, so check the @handle before you trust one. An offensive name can be reported and reset.</p>
      <h2>No selling or spam</h2>
      <p>No advertising, trading, links to shops or repeated messages. Nothing illegal.</p>
      <h2>Meeting safely</h2>
      <p>Events are for people aged 18 or older. Hold them only in public places, never in a home or hotel room. Flacon does not check who people are, and does not organise, supervise or insure events: going is your own decision.</p>
      <p>Tell someone you trust where you are going, make your own way there and back, watch your drink and belongings, and leave if anything feels wrong. Ask before spraying anyone, and mind allergies and the venue’s rules. No selling, entry fees or asking for money.</p>
      <h2>Age</h2>
      <p>You must be 13 or older, or the age your country requires, to share, like or comment, and 18 or older for events.</p>
      <h2>If something goes wrong</h2>
      <p>You can delete any comment on your own collection, block anyone, and report comments or people. The site owner may remove content or suspend someone who breaks these rules. Reports are not watched around the clock: if anyone is in danger, contact your local emergency services.</p>
      <p><Link href="/collections">Back to Collections</Link></p>
    </div>
  );
}
