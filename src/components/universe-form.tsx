"use client";

import { useActionState } from "react";
import { createUniverse } from "@/app/actions/studio";
import { FormError } from "@/components/ui";

export function UniverseForm() {
  const [state, action, pending] = useActionState(createUniverse, undefined);
  return (
    <form action={action} className="card space-y-3">
      <h2 className="font-semibold">Start a new universe</h2>
      <input name="name" className="input" placeholder="Name, e.g. The Glass Archipelago" required maxLength={80} aria-label="Universe name" />
      <textarea
        name="description"
        rows={3}
        maxLength={1000}
        className="input"
        placeholder="Describe the vibe, genre, rules or setting. The AI will keep everything consistent with this."
        aria-label="Universe description"
      />
      <FormError message={state?.error} />
      <button className="btn-primary" disabled={pending}>{pending ? "Creating…" : "Create universe"}</button>
    </form>
  );
}
