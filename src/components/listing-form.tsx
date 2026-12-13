"use client";

import { useActionState } from "react";
import { createListing, updateListing } from "@/app/actions/market";
import { FormError } from "@/components/ui";
import { LISTING_CATEGORIES } from "@/lib/utils";

type Existing = { id: string; title: string; priceCents: number; category: string; description: string; imageUrl: string | null };

export function ListingForm({ listing }: { listing?: Existing }) {
  const [state, action, pending] = useActionState(listing ? updateListing.bind(null, listing.id) : createListing, undefined);
  return (
    <form action={action} className="card space-y-4">
      <div>
        <label className="label" htmlFor="title">Title</label>
        <input id="title" name="title" className="input" required maxLength={100} placeholder="e.g. Hand-drawn character commission" defaultValue={listing?.title} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="price">Price (USD)</label>
          <input id="price" name="price" type="number" min="0" step="0.01" className="input" required placeholder="25.00" defaultValue={listing ? (listing.priceCents / 100).toFixed(2) : undefined} />
        </div>
        <div>
          <label className="label" htmlFor="category">Category</label>
          <select id="category" name="category" className="input" defaultValue={listing?.category ?? "Other"}>
            {LISTING_CATEGORIES.map((c) => <option key={c}>{c}</option>)}
          </select>
        </div>
      </div>
      <div>
        <label className="label" htmlFor="description">Description</label>
        <textarea id="description" name="description" rows={5} className="input" required maxLength={3000} placeholder="Condition, what's included, delivery or pickup details…" defaultValue={listing?.description} />
      </div>
      <div>
        <label className="label" htmlFor="imageUrl">Photo link (optional)</label>
        <input id="imageUrl" name="imageUrl" className="input" placeholder="https://…" defaultValue={listing?.imageUrl ?? ""} />
      </div>
      <FormError message={state?.error} />
      <button className="btn-primary" disabled={pending}>{pending ? "Saving…" : listing ? "Save changes" : "Publish listing"}</button>
    </form>
  );
}
