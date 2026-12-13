"use client";

import { useActionState } from "react";
import { updateProfile } from "@/app/actions/social";
import { FormError } from "@/components/ui";
import type { User } from "@/db/schema";

export function ProfileForm({ user }: { user: Pick<User, "name" | "username" | "bio" | "avatarUrl"> }) {
  const [state, action, pending] = useActionState(updateProfile, undefined);
  return (
    <form action={action} className="card space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="name">Name</label>
          <input id="name" name="name" defaultValue={user.name} className="input" required />
        </div>
        <div>
          <label className="label" htmlFor="username">Username</label>
          <input id="username" name="username" defaultValue={user.username} className="input" required />
        </div>
      </div>
      <div>
        <label className="label" htmlFor="bio">Bio</label>
        <textarea id="bio" name="bio" defaultValue={user.bio} rows={3} maxLength={280} className="input" />
      </div>
      <div>
        <label className="label" htmlFor="avatarUrl">Profile picture link</label>
        <input id="avatarUrl" name="avatarUrl" defaultValue={user.avatarUrl ?? ""} className="input" placeholder="https://…" />
      </div>
      <FormError message={state?.error} />
      {state?.ok && <p className="text-sm text-green-600">Profile saved.</p>}
      <button className="btn-primary" disabled={pending}>{pending ? "Saving…" : "Save changes"}</button>
    </form>
  );
}
