import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { PAGE_SIZE, getPosts, homeFeedFilter, mediaPostsFilter, suggestedCreators } from "@/lib/queries";
import { PostComposer } from "@/components/post-composer";
import { PostCard } from "@/components/post-card";
import { ClipRail, CreatorCard } from "@/components/discover";
import { FollowButton } from "@/components/follow-button";
import { Icon } from "@/components/nav";
import { EmptyState } from "@/components/ui";

export const metadata = { title: "Feed" };

export default async function FeedPage({ searchParams }: PageProps<"/feed">) {
  const user = await requireUser();
  const { before } = await searchParams;
  const cursor = typeof before === "string" ? before : undefined;
  const [feed, clips, creators] = await Promise.all([
    getPosts(user.id, homeFeedFilter(user.id), PAGE_SIZE, cursor),
    cursor ? Promise.resolve([]) : getPosts(user.id, mediaPostsFilter("video"), 10),
    suggestedCreators(user.id, 5),
  ]);
  const isNew = !cursor && (feed.length < 3 || !user.bio);
  const firstName = user.name.split(" ")[0];

  return (
    <div className="mx-auto flex max-w-6xl gap-8">
      <div className="min-w-0 max-w-2xl flex-1 space-y-5">
        {isNew ? (
          <section aria-labelledby="welcome" className="hero animate-fade-up">
            <p className="eyebrow text-brand-200">Welcome to the iffyverse, {firstName}</p>
            <h1 id="welcome" className="mt-2 text-3xl font-semibold tracking-tight text-white md:text-4xl">
              What if…?
            </h1>
            <p className="mt-2 max-w-md text-[15px] text-zinc-300">
              Turn any photo into a simulated future with PAN 2, share it, and follow creators exploring other possibilities.
            </p>
            <ol className="mt-6 grid gap-3 sm:grid-cols-3">
              {[
                { href: "/studio", n: 1, title: "Simulate a what-if", body: "Upload a photo, describe a change, watch it play out." },
                { href: "/settings", n: 2, title: "Finish your profile", body: user.bio ? "Done ✓" : "Add a bio so people know who you are." },
                { href: "/explore", n: 3, title: "Follow creators", body: "Their posts and clips appear here." },
              ].map((s) => (
                <li key={s.n}>
                  <Link href={s.href} className="block h-full rounded-2xl border border-white/10 bg-zinc-950/40 p-4 backdrop-blur transition hover:border-brand-400/60 hover:bg-zinc-950/60">
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white/10 text-xs font-semibold text-white">{s.n}</span>
                    <p className="mt-3 text-sm font-semibold text-white">{s.title}</p>
                    <p className="mt-1 text-[13px] text-zinc-300">{s.body}</p>
                  </Link>
                </li>
              ))}
            </ol>
          </section>
        ) : (
          <div className="flex items-end justify-between">
            <div>
              <h1 className="text-[1.75rem] font-semibold tracking-tight text-white md:text-3xl">{cursor ? "Earlier posts" : "Your feed"}</h1>
              <p className="mt-1 text-sm text-zinc-400">From you and the people you follow.</p>
            </div>
            <Link href="/saved" className="btn-secondary text-sm">Saved</Link>
          </div>
        )}

        {clips.length > 0 && (
          <section aria-labelledby="now-playing" className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 id="now-playing" className="eyebrow">Now playing in the iffyverse</h2>
              <Link href="/explore?type=video" className="text-xs font-medium text-brand-300 hover:text-brand-200">See all</Link>
            </div>
            <ClipRail posts={clips} viewerId={user.id} />
          </section>
        )}

        {cursor ? (
          <Link href="/feed" className="block text-center text-sm text-brand-300 hover:underline">↑ Back to newest</Link>
        ) : (
          <PostComposer user={user} />
        )}

        {feed.length === 0 ? (
          <EmptyState
            title="Your feed is quiet"
            body="Follow creators on Explore to see their posts here, or share your first post above."
            href="/explore"
            cta="Discover creators"
          />
        ) : (
          feed.map((p) => <PostCard key={p.id} post={p} viewerId={user.id} />)
        )}
        {feed.length === PAGE_SIZE && (
          <Link href={`/feed?before=${encodeURIComponent(feed.at(-1)!.createdAt.toISOString())}`} className="btn-secondary w-full">
            Older posts
          </Link>
        )}
      </div>

      {/* Contextual rail (large screens) */}
      <aside className="sticky top-8 hidden h-fit w-80 shrink-0 space-y-4 xl:block" aria-label="Suggestions">
        <Link href="/studio" className="hero block p-5 transition hover:border-brand-400/50 md:p-5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/10 text-white"><Icon name="studio" /></span>
          <p className="mt-3 font-semibold text-white">Create with PAN 2</p>
          <p className="mt-1 text-[13px] text-zinc-300">Upload a photo and simulate what happens next — up to 20 seconds of video.</p>
          <span className="mt-3 inline-block text-[13px] font-medium text-brand-200">Open Studio →</span>
        </Link>
        {creators.length > 0 && (
          <section className="card space-y-4" aria-labelledby="who-to-follow">
            <h2 id="who-to-follow" className="eyebrow">Creators to follow</h2>
            {creators.map((c) => (
              <CreatorCard key={c.id} creator={c}>
                <FollowButton targetId={c.id} following={false} compact />
              </CreatorCard>
            ))}
            <Link href="/explore" className="block text-[13px] font-medium text-brand-300 hover:text-brand-200">Explore more creators</Link>
          </section>
        )}
        <p className="px-1 text-xs text-zinc-600">
          <Link href="/terms" className="hover:text-zinc-400">Terms</Link> · <Link href="/privacy" className="hover:text-zinc-400">Privacy</Link> · <Link href="/guidelines" className="hover:text-zinc-400">Guidelines</Link>
        </p>
      </aside>
    </div>
  );
}
