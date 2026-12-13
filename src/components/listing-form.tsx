"use client";

import { useActionState } from "react";
import { createListing } from "@/app/actions/market";
import { FormError } from "@/components/ui";
import { LISTING_CATEGORIES } from "@/lib/utils";

export function ListingForm() {
  const [state, action, pending] = useActionState(createListing, undefined);
  return (
    <form action={action} className="card space-y-4">
      <div>
        <label className="label" htmlFor="title">Title</label>
        <input id="title" name="title" className="input" required maxLength={100} placeholder="e.g. Hand-drawn character commission" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="price">Price (USD)</label>
          <input id="price" name="price" type="number" min="0" step="0.01" className="input" required placeholder="25.00" />
        </div>
        <div>
          <label className="label" htmlFor="category">Category</label>
          <select id="category" name="category" className="input" defaultValue="Other">
            {LISTING_CATEGORIES.map((c) => <option key={c}>{c}</option>)}
          </select>
        </div>
      </div>
      <div>
        <label className="label" htmlFor="description">Description</label>
        <textarea id="description" name="description" rows={5} className="input" required maxLength={3000} placeholder="Condition, what's included, delivery or pickup details…" />
      </div>
      <div>
        <label className="label" htmlFor="imageUrl">Photo link (optional)</label>
        <input id="imageUrl" name="imageUrl" className="input" placeholder="https://…" />
      </div>
      <FormError message={state?.error} />
      <button className="btn-primary" disabled={pending}>{pending ? "Publishing…" : "Publish listing"}</button>
    </form>
  );
}
