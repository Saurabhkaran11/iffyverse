import { SUPPORT_EMAIL } from "@/lib/support";

export const metadata = { title: "Privacy policy" };

export default function Privacy() {
  return (
    <>
      <h1>Privacy policy</h1>
      <p className="text-sm text-zinc-500">Draft — last updated 13 December 2026. To be reviewed by counsel before public launch.</p>
      <h2>What we collect</h2>
      <ul>
        <li>Account: name, username, email, password hash (never the password itself), optional bio and avatar link.</li>
        <li>Content you create: posts, comments, messages, listings, projects, notes, universes, uploaded photos and generated videos.</li>
        <li>Security records: failed sign-in attempts (account and IP address) kept for 15 minutes for lockout.</li>
        <li>Product events: which features are used (e.g. &ldquo;post created&rdquo;), tied to your user id, in server logs. No advertising trackers.</li>
      </ul>
      <h2>Who processes it</h2>
      <ul>
        <li>Vercel (hosting and file storage) and Neon (database), in the United States.</li>
        <li>Reactor (PAN 2 world model): the photo and simulation plan you submit, to generate the video.</li>
        <li>Anthropic (Claude): your what-if text and photo, to write the simulation plan and studio text.</li>
        <li>Google, only if you choose Google sign-in.</li>
      </ul>
      <h2>Your choices</h2>
      <ul>
        <li>Download your data: Settings → Download my data.</li>
        <li>Delete your account: Settings → Delete account removes your profile and content from our database immediately.</li>
        <li>Log out on all devices: Settings → Log out everywhere.</li>
        <li>Block people and report content from their profile or the item itself.</li>
      </ul>
      <h2>Contact</h2>
      <p>{SUPPORT_EMAIL ? <>Email <a className="text-brand-300 underline" href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>.</> : "Privacy requests: use the Report button on your own profile with the subject \"privacy\"."}</p>
    </>
  );
}
