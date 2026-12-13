import { eq, sql } from "drizzle-orm";
import { aiUsage, db } from "@/db";

/**
 * Spending caps for paid AI calls. Every request reserves a row in ai_usage *before* calling the
 * provider, so refused or failed requests still count unless we explicitly refund them.
 * "Day" is a rolling 24 hours. All limits can be overridden with env vars.
 */
export type UsageKind = "simulation" | "creation";

const num = (v: string | undefined, fallback: number) => {
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 && v !== undefined && v !== "" ? n : fallback;
};

export function limitsFor(kind: UsageKind) {
  return kind === "simulation"
    ? {
        hour: num(process.env.SIM_HOURLY_LIMIT, 10),
        day: num(process.env.SIM_DAILY_LIMIT, 30),
        globalDay: num(process.env.SIM_GLOBAL_DAILY_LIMIT, 300),
      }
    : {
        hour: num(process.env.AI_HOURLY_LIMIT, 20),
        day: num(process.env.AI_DAILY_LIMIT, 60),
        globalDay: num(process.env.AI_GLOBAL_DAILY_LIMIT, 1000),
      };
}

const NOUN: Record<UsageKind, string> = { simulation: "simulations", creation: "creations" };

type Counts = { hour: number; day: number; global: number };

async function countUsage(q: Pick<typeof db, "execute">, userId: string, kind: UsageKind): Promise<Counts> {
  const rows = (await q.execute(sql`
    select
      count(*) filter (where user_id = ${userId} and created_at > now() - interval '1 hour')::int as hour,
      count(*) filter (where user_id = ${userId})::int as day,
      count(*)::int as global
    from ai_usage
    where kind = ${kind} and created_at > now() - interval '24 hours'
  `)) as unknown as Counts[];
  return rows[0] ?? { hour: 0, day: 0, global: 0 };
}

export type Reservation = { ok: true; id: string } | { ok: false; status: 429 | 503; error: string };

/** Checks every cap and records the request in one transaction, so parallel requests can't slip past. */
export async function reserveUsage(userId: string, kind: UsageKind): Promise<Reservation> {
  const limits = limitsFor(kind);
  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${"ai_usage:" + kind}))`);
    const used = await countUsage(tx, userId, kind);
    if (used.global >= limits.globalDay) {
      console.warn(`[quota] global daily ${kind} cap reached (${used.global}/${limits.globalDay})`);
      return { ok: false as const, status: 503 as const, error: `iffyverse has reached today's capacity for ${NOUN[kind]}. Please try again later.` };
    }
    if (used.day >= limits.day) {
      return { ok: false as const, status: 429 as const, error: `You've used all ${limits.day} ${NOUN[kind]} for today. More free up over the next 24 hours.` };
    }
    if (used.hour >= limits.hour) {
      return { ok: false as const, status: 429 as const, error: `You've reached the limit of ${limits.hour} ${NOUN[kind]} per hour. Please try again later.` };
    }
    const [row] = await tx.insert(aiUsage).values({ userId, kind }).returning({ id: aiUsage.id });
    if (used.global + 1 >= limits.globalDay * 0.8) {
      console.warn(`[quota] global daily ${kind} usage at ${used.global + 1}/${limits.globalDay}`);
    }
    return { ok: true as const, id: row.id };
  });
}

/** Gives the request back when we failed before the user got anything (our outage, not their usage). */
export async function refundUsage(id: string) {
  await db.delete(aiUsage).where(eq(aiUsage.id, id)).catch((err) => console.error("refundUsage", err));
}

/** What the UI shows: how many requests the user has left right now. */
export async function quotaStatus(userId: string, kind: UsageKind) {
  const limits = limitsFor(kind);
  const used = await countUsage(db, userId, kind);
  const left = Math.max(0, Math.min(limits.day - used.day, limits.hour - used.hour, limits.globalDay - used.global));
  return { left, dayLimit: limits.day, usedToday: used.day, globalUsed: used.global, globalLimit: limits.globalDay };
}

/** Site-wide usage over the last 24 hours, for the admin page. */
export async function globalUsage() {
  const rows = (await db.execute(sql`
    select kind, count(*)::int as used, count(distinct user_id)::int as users
    from ai_usage where created_at > now() - interval '24 hours' group by kind
  `)) as unknown as { kind: UsageKind; used: number; users: number }[];
  return (["simulation", "creation"] as const).map((kind) => {
    const r = rows.find((x) => x.kind === kind);
    return { kind, used: r?.used ?? 0, users: r?.users ?? 0, limit: limitsFor(kind).globalDay };
  });
}
