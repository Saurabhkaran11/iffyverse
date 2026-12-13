import Link from "next/link";
import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { db, listingFavorites, listings, users } from "@/db";
import { requireUser } from "@/lib/auth";
import { deleteListing, sendMessage, setListingStatus, toggleFavorite } from "@/app/actions/market";
import { ReportButton } from "@/components/safety";
import { Avatar, Badge } from "@/components/ui";
import { ConfirmSubmit } from "@/components/confirm-submit";
import { SubmitButton } from "@/components/submit-button";
import { formatPrice, timeAgo } from "@/lib/utils";

export async function generateMetadata({ params }: PageProps<"/market/[id]">) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return { title: "Listing" };
  const [l] = await db.select({ title: listings.title }).from(listings).where(eq(listings.id, id));
  return { title: l?.title ?? "Listing" };
}

export default async function ListingPage({ params }: PageProps<"/market/[id]">) {
  const user = await requireUser();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [row] = await db
    .select({ listing: listings, seller: { id: users.id, name: users.name, username: users.username, avatarUrl: users.avatarUrl } })
    .from(listings)
    .innerJoin(users, eq(users.id, listings.sellerId))
    .where(eq(listings.id, id));
  if (!row) notFound();
  const { listing, seller } = row;
  const isMine = seller.id === user.id;
  const fav = (
    await db
      .select({ x: listingFavorites.userId })
      .from(listingFavorites)
      .where(and(eq(listingFavorites.userId, user.id), eq(listingFavorites.listingId, listing.id)))
  ).length > 0;

  return (
    <div className="mx-auto max-w-4xl">
      <Link href="/market" className="text-sm text-zinc-500 hover:underline">← Marketplace</Link>
      <div className="mt-3 grid gap-6 md:grid-cols-2">
        <div className="card aspect-square overflow-hidden p-0">
          {listing.imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={listing.imageUrl} alt={listing.title} className="h-full w-full object-cover" />
          ) : (
            <div className="flex h-full items-center justify-center bg-gradient-to-br from-brand-100 to-fuchsia-100 text-6xl font-bold text-brand-500/60 dark:from-brand-700/30 dark:to-fuchsia-900/30">
              {listing.title[0]}
            </div>
          )}
        </div>
        <div className="space-y-4">
          <div>
            <div className="flex gap-2">
              <Badge>{listing.category}</Badge>
              {listing.status === "sold" && <Badge className="bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900">Sold</Badge>}
            </div>
            <h1 className="mt-2 text-2xl font-bold">{listing.title}</h1>
            <p className="mt-1 text-2xl font-semibold text-brand-600">{formatPrice(listing.priceCents)}</p>
            <p className="mt-1 text-xs text-zinc-500">Listed {timeAgo(listing.createdAt)}</p>
          </div>
          <p className="whitespace-pre-wrap text-sm leading-relaxed">{listing.description}</p>
          <Link href={`/u/${seller.username}`} className="card flex items-center gap-3 hover:border-brand-500">
            <Avatar user={seller} />
            <div>
              <p className="text-sm font-medium">{seller.name}</p>
              <p className="text-xs text-zinc-500">@{seller.username} · Seller</p>
            </div>
          </Link>

          {isMine ? (
            <div className="flex flex-wrap gap-2">
              <Link href={`/market/${listing.id}/edit`} className="btn-secondary">Edit</Link>
              <form action={setListingStatus.bind(null, listing.id, listing.status === "sold" ? "active" : "sold")}>
                <SubmitButton className="btn-secondary">{listing.status === "sold" ? "Mark as available" : "Mark as sold"}</SubmitButton>
              </form>
              <form action={deleteListing.bind(null, listing.id)}>
                <ConfirmSubmit message="Delete this listing?" className="btn-ghost text-red-600">Delete</ConfirmSubmit>
              </form>
            </div>
          ) : listing.status === "active" ? (
            <form action={sendMessage.bind(null, seller.username, listing.id)} className="card space-y-2">
              <label className="label" htmlFor="body">Message the seller</label>
              <textarea id="body" name="body" rows={3} required className="input" defaultValue={`Hi! Is "${listing.title}" still available?`} />
              <div className="flex items-center justify-between">
                <Link href={`/messages/${seller.username}`} className="text-xs text-brand-600 hover:underline">Open conversation</Link>
                <SubmitButton pendingText="Sending…">Send message</SubmitButton>
              </div>
            </form>
          ) : null}
          {!isMine && (
            <div className="flex items-center gap-4">
              <form action={toggleFavorite.bind(null, listing.id)}>
                <button className="btn-secondary" aria-pressed={fav}>{fav ? "♥ Saved" : "♡ Save"}</button>
              </form>
              <ReportButton type="listing" id={listing.id} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
