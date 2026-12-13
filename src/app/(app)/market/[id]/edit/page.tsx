import Link from "next/link";
import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { db, listings } from "@/db";
import { requireUser } from "@/lib/auth";
import { isUuid } from "@/lib/safety";
import { ListingForm } from "@/components/listing-form";
import { PageHeader } from "@/components/ui";

export const metadata = { title: "Edit listing" };

export default async function EditListingPage({ params }: PageProps<"/market/[id]/edit">) {
  const user = await requireUser();
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const [listing] = await db.select().from(listings).where(and(eq(listings.id, id), eq(listings.sellerId, user.id)));
  if (!listing) notFound(); // also hides other sellers' listings
  return (
    <div className="mx-auto max-w-2xl">
      <Link href={`/market/${id}`} className="text-sm text-zinc-500 hover:underline">← Back to listing</Link>
      <div className="mt-2"><PageHeader title="Edit listing" /></div>
      <ListingForm listing={listing} />
    </div>
  );
}
