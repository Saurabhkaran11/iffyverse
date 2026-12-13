import { requireUser } from "@/lib/auth";
import { getPosts, homeFeedFilter } from "@/lib/queries";
import { PostComposer } from "@/components/post-composer";
import { PostCard } from "@/components/post-card";
import Link from "next/link";
import { EmptyState, PageHeader } from "@/components/ui";

export const metadata = { title: "Feed" };

export default async function FeedPage() {
  const user = await requireUser();
  const feed = await getPosts(user.id, homeFeedFilter(user.id));
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <PageHeader title="Your feed" subtitle="Posts from you and the people you follow." />
      {(feed.length < 3 || !user.bio) && (
        <section aria-labelledby="getting-started" className="card space-y-3 border-brand-200 bg-brand-50/50 dark:border-brand-700/40 dark:bg-brand-700/10">
          <h2 id="getting-started" className="font-semibold">Get started</h2>
          <ol className="grid gap-2 text-sm sm:grid-cols-3">
            <li><Link href="/studio" className="block rounded-xl bg-white p-3 hover:ring-2 hover:ring-brand-500 dark:bg-zinc-900"><b>1. Simulate a what-if</b><br /><span className="text-zinc-500">Upload a photo and watch PAN 2 play out what happens next.</span></Link></li>
            <li><Link href="/settings" className="block rounded-xl bg-white p-3 hover:ring-2 hover:ring-brand-500 dark:bg-zinc-900"><b>2. Finish your profile</b><br /><span className="text-zinc-500">{user.bio ? "Done ✓" : "Add a bio so people know who you are."}</span></Link></li>
            <li><Link href="/explore" className="block rounded-xl bg-white p-3 hover:ring-2 hover:ring-brand-500 dark:bg-zinc-900"><b>3. Follow creators</b><br /><span className="text-zinc-500">Their posts and simulations show up here.</span></Link></li>
          </ol>
        </section>
      )}
      <PostComposer user={user} />
      {feed.length === 0 ? (
        <EmptyState
          title="Your feed is quiet"
          body="Follow people on Explore to see their posts here, or share your first post above."
          href="/explore"
          cta="Find people"
        />
      ) : (
        feed.map((p) => <PostCard key={p.id} post={p} viewerId={user.id} />)
      )}
    </div>
  );
}
