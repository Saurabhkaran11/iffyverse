import Link from "next/link";
import { notFound } from "next/navigation";
import { and, desc, eq } from "drizzle-orm";
import { creations, db, simulations, universes } from "@/db";
import { requireUser } from "@/lib/auth";
import { quotaStatus } from "@/lib/quota";
import { aiEnabled } from "@/lib/ai";
import { deleteCreation, deleteUniverse } from "@/app/actions/studio";
import { Generator } from "@/components/generator";
import { Simulator } from "@/components/simulator";
import { pan2Backend, pan2Enabled } from "@/lib/pan2";
import { refreshSimulation, toClient } from "@/lib/simulations";
import { Markdown } from "@/components/markdown";
import { ConfirmSubmit } from "@/components/confirm-submit";
import { Badge } from "@/components/ui";
import { timeAgo } from "@/lib/utils";

export const metadata = { title: "Universe" };

export default async function UniversePage({ params }: PageProps<"/studio/[id]">) {
  const user = await requireUser();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [universe] = await db
    .select()
    .from(universes)
    .where(and(eq(universes.id, id), eq(universes.ownerId, user.id)));
  if (!universe) notFound();
  const items = await db
    .select()
    .from(creations)
    .where(eq(creations.universeId, id))
    .orderBy(desc(creations.createdAt));
  const simRows = await db
    .select()
    .from(simulations)
    .where(eq(simulations.universeId, id))
    .orderBy(desc(simulations.createdAt))
    .limit(30);
  const sims = await Promise.all(simRows.map(refreshSimulation));

  return (
    <div className="mx-auto max-w-4xl space-y-8">
      <div>
        <Link href="/studio" className="text-sm text-zinc-400 hover:text-white">← All universes</Link>
        <div className="mt-3 flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="eyebrow">Universe</p>
            <h1 className="mt-1 text-3xl font-semibold tracking-tight text-white">{universe.name}</h1>
            {universe.description && <p className="mt-1.5 max-w-xl text-[15px] text-zinc-400">{universe.description}</p>}
          </div>
          <form action={deleteUniverse.bind(null, universe.id)}>
            <ConfirmSubmit message="Delete this universe and all its creations?" className="btn-ghost text-sm text-red-300 hover:text-red-200">
              Delete universe
            </ConfirmSubmit>
          </form>
        </div>
      </div>

      <Simulator universeId={universe.id} initial={sims.map(toClient)} pan2Connected={pan2Enabled()} canChain={pan2Backend() === "reactor"} quotaLeft={(await quotaStatus(user.id, "simulation")).left} />

      <div>
        <h2 className="mb-3 text-xl font-semibold tracking-tight text-white">Story writer</h2>
        <Generator universeId={universe.id} enabled={aiEnabled()} />
      </div>

      <section className="space-y-4">
        <h2 className="eyebrow">Canon ({items.length})</h2>
        {items.length === 0 && <p className="text-sm text-zinc-500">Nothing here yet. Generate your first creation above.</p>}
        {items.map((c) => (
          <article key={c.id} className="card">
            <div className="mb-3 flex items-center gap-2 text-xs text-zinc-500">
              <Badge>{c.kind}</Badge>
              <span className="truncate">“{c.prompt}”</span>
              <span className="ml-auto shrink-0">{timeAgo(c.createdAt)}</span>
              <form action={deleteCreation.bind(null, c.id, universe.id)}>
                <ConfirmSubmit message="Delete this creation?" className="text-zinc-400 hover:text-red-600">Delete</ConfirmSubmit>
              </form>
            </div>
            <Markdown>{c.content}</Markdown>
          </article>
        ))}
      </section>
    </div>
  );
}
