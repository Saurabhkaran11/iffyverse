import { requireUser } from "@/lib/auth";
import { deleteAccount } from "@/app/actions/social";
import { logout } from "@/app/actions/auth";
import { ProfileForm } from "@/components/profile-form";
import { PageHeader } from "@/components/ui";
import { InstallButton } from "@/components/pwa";
import { ConfirmSubmit } from "@/components/confirm-submit";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  const user = await requireUser();
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <PageHeader title="Settings" subtitle={`Signed in as ${user.email}`} />
      <ProfileForm user={user} />
      <div className="card space-y-3">
        <h2 className="font-semibold">Install the app</h2>
        <p className="text-sm text-zinc-500">Add iffyverse to your home screen or desktop for a full-screen, app-like experience.</p>
        <InstallButton />
      </div>
      <div className="card flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-semibold">Session</h2>
          <p className="text-sm text-zinc-500">Log out of iffyverse on this device.</p>
        </div>
        <form action={logout}><button className="btn-secondary">Log out</button></form>
      </div>
      <div className="card flex flex-wrap items-center justify-between gap-3 border-red-200 dark:border-red-900">
        <div>
          <h2 className="font-semibold text-red-600">Delete account</h2>
          <p className="text-sm text-zinc-500">Permanently removes your profile, posts, listings, universes and projects.</p>
        </div>
        <form action={deleteAccount}>
          <ConfirmSubmit
            message="Delete your account and everything in it? This cannot be undone."
            className="btn bg-red-600 text-white hover:bg-red-700"
          >
            Delete my account
          </ConfirmSubmit>
        </form>
      </div>
    </div>
  );
}
