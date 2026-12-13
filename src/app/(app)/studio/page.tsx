import Link from "next/link";
import { desc, eq, sql } from "drizzle-orm";
import { creations, db, universes } from "@/db";
import { requireUser } from "@/lib/auth";
import { aiEnabled } from "@/lib/ai";
import { UniverseForm } from "@/components/universe-form";
import { PageHeader } from "@/components/ui";
import { timeAgo } from "@/lib/utils";

export const metadata = { title: "AI Studio" };

export default async function StudioPage() {
  const user = await requireUser();
  const list = await db
    .select({
      id: universes.id,
      name: universes.name,
      description: universes.description,
      createdAt: universes.createdAt,
      count: sql<number>`(select count(*)::int from ${creations} where ${creations.universeId} = ${universes.id})`,
    })
    .from(universes)
    .where(eq(universes.ownerId, user.id))
    .orderBy(desc(universes.createdAt));

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <PageHeader title="AI Studio" subtitle="Build universes, simulate what-ifs with the PAN 2 world model, and write stories with AI." />
      {!aiEnabled() && (
        <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:bg-amber-950 dark:text-amber-200">
          AI generation isn&apos;t switched on for this site yet (no <code>ANTHROPIC_API_KEY</code>). You can still create universes now.
        </p>
      )}
      <div className="grid gap-6 lg:grid-cols-[1fr_1.4fr]">
        <UniverseForm />
        <div className="space-y-3">
          {list.length === 0 ? (
            <div className="card text-sm text-zinc-500">No universes yet. Create your first one to start generating.</div>
          ) : (
            list.map((u) => (
              <Link key={u.id} href={`/studio/${u.id}`} className="card block transition hover:border-brand-500">
                <div className="flex items-center justify-between">
                  <h3 className="font-semibold">{u.name}</h3>
                  <span className="text-xs text-zinc-400">{timeAgo(u.createdAt)}</span>
                </div>
                {u.description && <p className="mt-1 line-clamp-2 text-sm text-zinc-500">{u.description}</p>}
                <p className="mt-2 text-xs text-brand-600">{u.count} creation{u.count === 1 ? "" : "s"}</p>
              </Link>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
