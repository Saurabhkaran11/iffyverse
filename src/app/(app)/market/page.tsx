import Link from "next/link";
import { and, asc, desc, eq, ilike, inArray, or, type SQL } from "drizzle-orm";
import { db, listingFavorites, listings, users } from "@/db";
import { requireUser } from "@/lib/auth";
import { EmptyState, PageHeader } from "@/components/ui";
import { LISTING_CATEGORIES, cn, formatPrice } from "@/lib/utils";

export const metadata = { title: "Marketplace" };

export default async function MarketPage({ searchParams }: PageProps<"/market">) {
  const user = await requireUser();
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const category = typeof sp.category === "string" ? sp.category : "";
  const mine = sp.mine === "1";
  const saved = sp.saved === "1";
  const SORTS = { new: "Newest", price_asc: "Price: low to high", price_desc: "Price: high to low" } as const;
  const sort = (typeof sp.sort === "string" && sp.sort in SORTS ? sp.sort : "new") as keyof typeof SORTS;

  const filters: SQL[] = [];
  if (mine) filters.push(eq(listings.sellerId, user.id));
  else if (saved) filters.push(inArray(listings.id, db.select({ id: listingFavorites.listingId }).from(listingFavorites).where(eq(listingFavorites.userId, user.id))));
  else filters.push(eq(listings.status, "active"));
  if (q) {
    const like = `%${q.replace(/[%_]/g, "")}%`;
    filters.push(or(ilike(listings.title, like), ilike(listings.description, like))!);
  }
  if ((LISTING_CATEGORIES as readonly string[]).includes(category)) filters.push(eq(listings.category, category));

  const items = await db
    .select({
      id: listings.id,
      title: listings.title,
      priceCents: listings.priceCents,
      category: listings.category,
      imageUrl: listings.imageUrl,
      status: listings.status,
      seller: users.username,
    })
    .from(listings)
    .innerJoin(users, eq(users.id, listings.sellerId))
    .where(and(...filters))
    .orderBy(sort === "price_asc" ? asc(listings.priceCents) : sort === "price_desc" ? desc(listings.priceCents) : desc(listings.createdAt))
    .limit(60);

  const href = (params: Record<string, string>) => {
    const u = new URLSearchParams({ ...(q && { q }), ...(category && { category }), ...(mine && { mine: "1" }), ...(saved && { saved: "1" }), ...(sort !== "new" && { sort }), ...params });
    for (const [k, v] of [...u.entries()]) if (!v) u.delete(k);
    return `/market?${u}`;
  };

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <PageHeader
        title="Marketplace"
        subtitle="Buy and sell with the community."
        action={<Link href="/market/new" className="btn-primary">+ Sell something</Link>}
      />
      <form className="flex gap-2">
        <input name="q" defaultValue={q} className="input" placeholder="Search listings" aria-label="Search listings" />
        {category && <input type="hidden" name="category" value={category} />}
        {mine && <input type="hidden" name="mine" value="1" />}
        {saved && <input type="hidden" name="saved" value="1" />}
        <label htmlFor="sort" className="sr-only">Sort by</label>
        <select id="sort" name="sort" defaultValue={sort} className="input w-auto">
          {Object.entries(SORTS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <button className="btn-primary">Search</button>
      </form>
      <div className="flex flex-wrap gap-2 text-sm">
        <Link href={href({ category: "" })} className={cn("rounded-full border px-3 py-1", !category ? "border-brand-600 bg-brand-600 text-white" : "border-zinc-300 dark:border-zinc-700")}>All</Link>
        {LISTING_CATEGORIES.map((c) => (
          <Link key={c} href={href({ category: c })} className={cn("rounded-full border px-3 py-1", category === c ? "border-brand-600 bg-brand-600 text-white" : "border-zinc-300 dark:border-zinc-700")}>
            {c}
          </Link>
        ))}
        <Link href={href({ saved: saved ? "" : "1", mine: "" })} className={cn("ml-auto rounded-full border px-3 py-1", saved ? "border-brand-600 bg-brand-600 text-white" : "border-zinc-300 dark:border-zinc-700")}>
          ♥ Saved
        </Link>
        <Link href={href({ mine: mine ? "" : "1", saved: "" })} className={cn("rounded-full border px-3 py-1", mine ? "border-brand-600 bg-brand-600 text-white" : "border-zinc-300 dark:border-zinc-700")}>
          My listings
        </Link>
      </div>
      {items.length === 0 ? (
        <EmptyState title="No listings found" body={mine ? "You haven't listed anything yet." : saved ? "Tap ♥ Save on a listing to keep it here." : "Try another search or category, or list something yourself."} href="/market/new" cta="Sell something" />
      ) : (
        <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
          {items.map((l) => (
            <Link key={l.id} href={`/market/${l.id}`} className="card overflow-hidden p-0 transition hover:border-brand-500">
              <div className="relative aspect-square bg-gradient-to-br from-brand-100 to-fuchsia-100 dark:from-brand-700/30 dark:to-fuchsia-900/30">
                {l.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={l.imageUrl} alt="" className="h-full w-full object-cover" />
                ) : (
                  <div className="flex h-full items-center justify-center text-3xl font-bold text-brand-500/60">{l.title[0]}</div>
                )}
                {l.status === "sold" && <span className="absolute left-2 top-2 rounded-full bg-zinc-900 px-2 py-0.5 text-xs text-white">Sold</span>}
              </div>
              <div className="p-3">
                <p className="font-semibold">{formatPrice(l.priceCents)}</p>
                <p className="truncate text-sm">{l.title}</p>
                <p className="truncate text-xs text-zinc-500">{l.category} · @{l.seller}</p>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
