import { requireUser } from "@/lib/auth";
import { getPosts, homeFeedFilter } from "@/lib/queries";
import { PostComposer } from "@/components/post-composer";
import { PostCard } from "@/components/post-card";
import { EmptyState, PageHeader } from "@/components/ui";

export const metadata = { title: "Feed" };

export default async function FeedPage() {
  const user = await requireUser();
  const feed = await getPosts(user.id, homeFeedFilter(user.id));
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <PageHeader title="Your feed" subtitle="Posts from you and the people you follow." />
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
