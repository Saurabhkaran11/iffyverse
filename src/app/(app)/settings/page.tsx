import { requireUser } from "@/lib/auth";
import { deleteAccount, setShowPresence } from "@/app/actions/social";
import { logout, logoutEverywhere } from "@/app/actions/auth";
import { ProfileForm } from "@/components/profile-form";
import { PageHeader } from "@/components/ui";
import { ThemePicker } from "@/components/theme";
import { InstallButton } from "@/components/pwa";
import { ConfirmSubmit } from "@/components/confirm-submit";
import { isAdmin } from "@/lib/admin";
import Link from "next/link";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  const user = await requireUser();
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <PageHeader title="Settings" subtitle={`Signed in as ${user.email}`} />
      {isAdmin(user) && (
        <Link href="/admin/reports" className="card flex items-center justify-between hover:border-brand-500">
          <span className="font-semibold">Moderation queue</span>
          <span className="text-sm text-brand-300">Open →</span>
        </Link>
      )}
      <ProfileForm user={user} />
      <div className="card flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-semibold">Appearance</h2>
          <p className="text-sm text-zinc-500">Choose light or dark, or follow your device. Saved on this device.</p>
        </div>
        <ThemePicker />
      </div>
      <div className="card space-y-3">
        <h2 className="font-semibold">Install the app</h2>
        <p className="text-sm text-zinc-500">Add iffyverse to your home screen or desktop for a full-screen, app-like experience.</p>
        <InstallButton />
      </div>
      <div className="card flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-semibold">Online status</h2>
          <p className="text-sm text-zinc-500">
            {user.showPresence ? "People you chat with can see when you're online or last seen." : "Hidden. You also won't see other people's status."}
          </p>
        </div>
        <form action={setShowPresence.bind(null, !user.showPresence)}>
          <button className="btn-secondary">{user.showPresence ? "Hide my status" : "Show my status"}</button>
        </form>
      </div>
      <div className="card space-y-3">
        <div>
          <h2 className="font-semibold">Sessions</h2>
          <p className="text-sm text-zinc-500">Log out here, or on every phone and computer where you&rsquo;re signed in (use this if you think someone else has access).</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <form action={logout}><button className="btn-secondary">Log out</button></form>
          <form action={logoutEverywhere}>
            <ConfirmSubmit message="Log out on all devices? You'll need to sign in again everywhere." className="btn-secondary">Log out everywhere</ConfirmSubmit>
          </form>
        </div>
      </div>
      <div className="card flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-semibold">Your data</h2>
          <p className="text-sm text-zinc-500">Download your profile, posts, messages, simulations, listings and projects as a JSON file.</p>
        </div>
        <a href="/api/account/export" className="btn-secondary" download>Download my data</a>
      </div>
      <div className="card flex flex-wrap items-center justify-between gap-3 border-red-200 dark:border-red-900">
        <div>
          <h2 className="font-semibold text-red-600">Delete account</h2>
          <p className="text-sm text-zinc-500">Permanently removes your profile, posts, listings, universes and projects.</p>
        </div>
        <form action={deleteAccount}>
          <ConfirmSubmit
            message="Delete your account and everything in it? This cannot be undone."
            className="btn bg-red-600 text-snow hover:bg-red-700"
          >
            Delete my account
          </ConfirmSubmit>
        </form>
      </div>
    </div>
  );
}
