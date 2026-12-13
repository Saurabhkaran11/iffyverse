import { SUPPORT_EMAIL } from "@/lib/support";

export const metadata = { title: "Terms of service" };

export default function Terms() {
  return (
    <>
      <h1>Terms of service</h1>
      <p className="text-sm text-zinc-500">Draft — last updated 13 December 2026. To be reviewed by counsel before public launch.</p>
      <h2>Using iffyverse</h2>
      <p>You need to be at least 13 (or the minimum age in your country) to use iffyverse. Keep your sign-in details safe; you&rsquo;re responsible for activity on your account.</p>
      <h2>Your content</h2>
      <p>You own what you post, upload or create. You give iffyverse a licence to store, display and process it so the service works (for example, to show your post to followers or send your photo to the PAN 2 world model to make a video). You can delete your content or your whole account at any time in Settings.</p>
      <h2>AI-generated content</h2>
      <p>Simulations and writing are produced by AI models (PAN 2 via Reactor, and Claude by Anthropic). They are predictions, not facts — don&rsquo;t rely on them for safety, engineering, medical or legal decisions. Don&rsquo;t upload photos of people without their permission.</p>
      <h2>Rules</h2>
      <p>Follow the <a className="text-brand-300 underline" href="/guidelines">Community guidelines</a>. We may remove content or suspend accounts that break them.</p>
      <h2>Marketplace</h2>
      <p>iffyverse does not process payments and is not a party to sales between users. Meet safely, and report scams.</p>
      <h2>No warranty</h2>
      <p>The service is provided as is. To the extent the law allows, iffyverse isn&rsquo;t liable for indirect losses.</p>
      <h2>Contact</h2>
      <p>{SUPPORT_EMAIL ? <>Email <a className="text-brand-300 underline" href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>.</> : "Use the Report button on any post, profile, message or listing to reach the team."}</p>
    </>
  );
}
