import Link from "next/link";
import { desc, eq, sql } from "drizzle-orm";
import { db, universes } from "@/db";
import { requireUser } from "@/lib/auth";
import { aiEnabled } from "@/lib/ai";
import { pan2Enabled } from "@/lib/pan2";
import { UniverseForm } from "@/components/universe-form";
import { timeAgo } from "@/lib/utils";

export const metadata = { title: "AI Studio" };

const COVER = "radial-gradient(circle at 30% 20%, rgb(124 58 237 / 0.55), transparent 60%), radial-gradient(circle at 80% 90%, rgb(34 211 238 / 0.3), transparent 55%), #0d0e24";

export default async function StudioPage() {
  const user = await requireUser();
  const list = await db
    .select({
      id: universes.id,
      name: universes.name,
      description: universes.description,
      createdAt: universes.createdAt,
      // Table-qualified on purpose: in a single-table select Drizzle writes bare column names, so
      // "${universes.id}" inside a subquery would resolve to the subquery's own id column.
      stories: sql<number>`(select count(*)::int from creations c where c.universe_id = "universes"."id")`,
      sims: sql<number>`(select count(*)::int from simulations s where s.universe_id = "universes"."id")`,
      cover: sql<string | null>`(select coalesce(s.last_frame_url, s.image_url) from simulations s where s.universe_id = "universes"."id" order by s.created_at desc limit 1)`,
    })
    .from(universes)
    .where(eq(universes.ownerId, user.id))
    .orderBy(desc(universes.createdAt));

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      <section className="hero">
        <div className="flex flex-wrap items-center gap-2">
          <span className="eyebrow text-brand-200">AI Studio</span>
          <span className={pan2Enabled() ? "chip-active min-h-6 px-2 text-[11px]" : "chip min-h-6 px-2 text-[11px]"}>
            <span className={`h-1.5 w-1.5 rounded-full ${pan2Enabled() ? "bg-emerald-400" : "bg-amber-400"}`} aria-hidden />
            {pan2Enabled() ? "PAN 2 connected" : "PAN 2 demo mode"}
          </span>
        </div>
        <h1 className="mt-3 max-w-2xl text-3xl font-semibold tracking-tight text-white md:text-5xl">
          Simulate <span className="text-gradient">what happens next</span>
        </h1>
        <p className="mt-3 max-w-xl text-[15px] text-zinc-300">
          Every simulation lives in a universe: a world with its own rules. Pick one below or start a new one, then upload a photo and ask &ldquo;what if…&rdquo;.
        </p>
        <ol className="mt-6 grid max-w-2xl gap-3 text-sm sm:grid-cols-3">
          {["Choose a universe", "Upload a starting photo", "Ask what if — watch PAN 2 play it out"].map((t, i) => (
            <li key={t} className="flex items-center gap-3 rounded-2xl border border-white/10 bg-zinc-950/40 px-3 py-2.5">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white/10 text-xs font-semibold text-white">{i + 1}</span>
              <span className="text-zinc-200">{t}</span>
            </li>
          ))}
        </ol>
      </section>

      {!aiEnabled() && (
        <p className="rounded-2xl border border-amber-400/25 bg-amber-400/10 px-4 py-3 text-sm text-amber-100">
          The AI story writer isn&apos;t switched on for this site yet (no <code>ANTHROPIC_API_KEY</code>). Universes and simulations still work.
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-[22rem_1fr]">
        <div className="lg:sticky lg:top-8 lg:h-fit">
          <UniverseForm />
        </div>
        <section aria-labelledby="your-universes" className="space-y-3">
          <h2 id="your-universes" className="eyebrow">Your universes</h2>
          {list.length === 0 ? (
            <div className="card px-6 py-12 text-center text-sm text-zinc-400">
              No universes yet. Create your first one — for example &ldquo;Backyard Physics&rdquo; — to start simulating.
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              {list.map((u) => (
                <Link key={u.id} href={`/studio/${u.id}`} className="card-interactive group overflow-hidden p-0">
                  <div className="relative aspect-video" style={{ background: COVER }}>
                    {u.cover && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={u.cover} alt="" loading="lazy" className="h-full w-full object-cover opacity-90 transition duration-500 group-hover:scale-[1.03]" />
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-zinc-950/90 via-transparent to-transparent" />
                    <span className="absolute bottom-3 left-4 right-4 truncate text-lg font-semibold text-white">{u.name}</span>
                  </div>
                  <div className="p-4">
                    {u.description && <p className="line-clamp-2 text-sm text-zinc-400">{u.description}</p>}
                    <p className="mt-3 flex gap-3 text-xs text-zinc-500">
                      <span className="text-brand-300">{u.sims} simulation{u.sims === 1 ? "" : "s"}</span>
                      <span>{u.stories} stor{u.stories === 1 ? "y" : "ies"}</span>
                      <span className="ml-auto">{timeAgo(u.createdAt)}</span>
                    </p>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
