import Link from "next/link";
import { eq, inArray } from "drizzle-orm";
import { db, posts, savedPosts } from "@/db";
import { requireUser } from "@/lib/auth";
import { getPosts } from "@/lib/queries";
import { PostCard } from "@/components/post-card";
import { EmptyState, PageHeader } from "@/components/ui";

export const metadata = { title: "Saved posts" };

export default async function SavedPage() {
  const user = await requireUser();
  const items = await getPosts(user.id, inArray(posts.id, db.select({ id: savedPosts.postId }).from(savedPosts).where(eq(savedPosts.userId, user.id))), 100);
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <PageHeader title="Saved posts" subtitle="Only you can see what you've saved." action={<Link href="/feed" className="btn-secondary text-sm">Back to feed</Link>} />
      {items.length === 0 ? (
        <EmptyState title="Nothing saved yet" body="Tap Save on any post to keep it here." href="/feed" cta="Go to feed" />
      ) : (
        items.map((p) => <PostCard key={p.id} post={p} viewerId={user.id} />)
      )}
    </div>
  );
}
