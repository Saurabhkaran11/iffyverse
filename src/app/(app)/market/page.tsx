import Link from "next/link";
import { and, asc, desc, eq, ilike, inArray, or, type SQL } from "drizzle-orm";
import { db, listingFavorites, listings, users } from "@/db";
import { requireUser } from "@/lib/auth";
import { Avatar, EmptyState } from "@/components/ui";
import { LISTING_CATEGORIES, cn, formatPrice } from "@/lib/utils";

export const metadata = { title: "Marketplace" };

const TONES: Record<string, [string, string]> = {
  Electronics: ["#1e3a8a", "#22d3ee"],
  "Art & Design": ["#6d28d9", "#f472b6"],
  Services: ["#4c1d95", "#a78bfa"],
  Fashion: ["#831843", "#f472b6"],
  Home: ["#134e4a", "#5eead4"],
  Books: ["#3b0764", "#c4b5fd"],
  Digital: ["#1e1b4b", "#818cf8"],
};
function categoryCover(c: string) {
  const [a, b] = TONES[c] ?? ["#2e1065", "#7c3aed"];
  return `radial-gradient(circle at 25% 20%, ${b}55, transparent 55%), linear-gradient(160deg, ${a} 0%, #0d0e24 100%)`;
}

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
      sellerName: users.name,
      sellerAvatar: users.avatarUrl,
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
      <section className="hero flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow text-brand-200">Market</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight text-white md:text-4xl">Creator marketplace</h1>
          <p className="mt-2 max-w-md text-[15px] text-zinc-300">Prints, commissions, gear and services from the community. Message sellers to arrange payment and delivery.</p>
        </div>
        <Link href="/market/new" className="btn-primary">+ Sell something</Link>
      </section>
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
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 text-sm md:mx-0 md:flex-wrap md:px-0">
        <Link href={href({ category: "" })} className={cn("shrink-0", !category ? "chip-active" : "chip")}>All</Link>
        {LISTING_CATEGORIES.map((c) => (
          <Link key={c} href={href({ category: c })} className={cn("shrink-0", category === c ? "chip-active" : "chip")}>
            {c}
          </Link>
        ))}
        <Link href={href({ saved: saved ? "" : "1", mine: "" })} className={cn("shrink-0 md:ml-auto", saved ? "chip-active" : "chip")}>
          ♥ Saved
        </Link>
        <Link href={href({ mine: mine ? "" : "1", saved: "" })} className={cn("shrink-0", mine ? "chip-active" : "chip")}>
          My listings
        </Link>
      </div>
      {items.length === 0 ? (
        <EmptyState title="No listings found" body={mine ? "You haven't listed anything yet." : saved ? "Tap ♥ Save on a listing to keep it here." : "Try another search or category, or list something yourself."} href="/market/new" cta="Sell something" />
      ) : (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-4 lg:grid-cols-4">
          {items.map((l) => (
            <Link key={l.id} href={`/market/${l.id}`} className="card-interactive group overflow-hidden p-0">
              <div className="relative aspect-[4/3]" style={{ background: categoryCover(l.category) }}>
                {l.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={l.imageUrl} alt="" loading="lazy" className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.04]" />
                ) : (
                  <div className="flex h-full items-center justify-center text-4xl font-semibold text-white/40" aria-hidden>{l.title[0]}</div>
                )}
                <span className="absolute bottom-2 left-2 rounded-full border border-white/15 bg-black/60 px-2.5 py-1 text-sm font-semibold text-white backdrop-blur">
                  {formatPrice(l.priceCents)}
                </span>
                {l.status === "sold" && <span className="absolute right-2 top-2 rounded-full bg-zinc-950/80 px-2 py-0.5 text-xs font-medium text-zinc-200">Sold</span>}
              </div>
              <div className="space-y-2 p-3">
                <p className="line-clamp-1 text-sm font-medium text-white">{l.title}</p>
                <div className="flex items-center gap-2 text-xs text-zinc-500">
                  <Avatar user={{ name: l.sellerName, avatarUrl: l.sellerAvatar }} size={18} />
                  <span className="truncate">@{l.seller}</span>
                  <span className="ml-auto shrink-0 rounded-full bg-white/[0.05] px-2 py-0.5 text-[11px] text-zinc-400">{l.category}</span>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
