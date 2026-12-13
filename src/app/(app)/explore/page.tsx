import Link from "next/link";
import { desc, ilike, ne, or, and } from "drizzle-orm";
import { db, users } from "@/db";
import { requireUser } from "@/lib/auth";
import { getPosts } from "@/lib/queries";
import { PostCard } from "@/components/post-card";
import { Avatar, EmptyState, PageHeader } from "@/components/ui";

export const metadata = { title: "Explore" };

export default async function ExplorePage({ searchParams }: PageProps<"/explore">) {
  const user = await requireUser();
  const { q } = await searchParams;
  const query = typeof q === "string" ? q.trim() : "";
  const like = `%${query.replace(/[%_]/g, "")}%`;

  const people = await db
    .select({ id: users.id, name: users.name, username: users.username, avatarUrl: users.avatarUrl, bio: users.bio })
    .from(users)
    .where(query ? and(ne(users.id, user.id), or(ilike(users.name, like), ilike(users.username, like))) : ne(users.id, user.id))
    .orderBy(desc(users.createdAt))
    .limit(query ? 30 : 8);

  const posts = query ? [] : await getPosts(user.id, undefined, 30);

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <PageHeader title="Explore" subtitle="Discover people and what everyone's posting." />
      <form className="flex gap-2">
        <input name="q" defaultValue={query} className="input" placeholder="Search people by name or username" aria-label="Search people" />
        <button className="btn-primary">Search</button>
      </form>

      <section>
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-zinc-500">
          {query ? `People matching “${query}”` : "New members"}
        </h2>
        {people.length === 0 ? (
          <p className="text-sm text-zinc-500">No people found.</p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {people.map((p) => (
              <Link key={p.id} href={`/u/${p.username}`} className="card flex items-center gap-3 transition hover:border-brand-500">
                <Avatar user={p} />
                <div className="min-w-0">
                  <p className="truncate font-medium">{p.name}</p>
                  <p className="truncate text-sm text-zinc-500">@{p.username}</p>
                  {p.bio && <p className="mt-0.5 line-clamp-1 text-xs text-zinc-500">{p.bio}</p>}
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      {!query && (
        <section className="space-y-4">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-zinc-500">Latest posts</h2>
          {posts.length === 0 ? (
            <EmptyState title="No posts yet" body="Be the first to post something." href="/feed" cta="Write a post" />
          ) : (
            posts.map((p) => <PostCard key={p.id} post={p} viewerId={user.id} />)
          )}
        </section>
      )}
    </div>
  );
}
