"use server";

import bcrypt from "bcryptjs";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { and, count, eq, gt, inArray, or, sql } from "drizzle-orm";
import { z } from "zod";
import { db, loginAttempts, users } from "@/db";
import { createSession, destroySession, requireUser } from "@/lib/auth";
import { track } from "@/lib/safety";

const LOCK_WINDOW_MS = 15 * 60_000;
const MAX_FAILURES = 10; // per account
const MAX_IP_FAILURES = 50; // per network address (higher: offices and phone carriers share addresses)

async function clientIp() {
  const h = await headers();
  return (h.get("x-forwarded-for")?.split(",")[0] ?? h.get("x-real-ip") ?? "unknown").trim();
}

export type FormState = { error?: string } | undefined;

const signupSchema = z.object({
  name: z.string().trim().min(1, "Enter your name").max(60),
  username: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9_]{3,20}$/, "Username: 3–20 letters, numbers or underscores"),
  email: z.string().trim().toLowerCase().email("Enter a valid email"),
  password: z.string().min(8, "Password must be at least 8 characters").max(100),
});

export async function signup(_: FormState, formData: FormData): Promise<FormState> {
  const parsed = signupSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { name, username, email, password } = parsed.data;

  const existing = await db
    .select({ email: users.email, username: users.username })
    .from(users)
    .where(or(eq(users.email, email), eq(users.username, username)))
    .limit(1);
  if (existing.length) {
    return {
      error: existing[0].email === email ? "An account with that email already exists" : "That username is taken",
    };
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const [user] = await db
    .insert(users)
    .values({ name, username, email, passwordHash })
    .returning({ id: users.id });
  await createSession(user.id);
  track("signup_completed", user.id, { method: "email" });
  redirect("/feed");
}

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().min(1, "Enter your email or username"),
  password: z.string().min(1, "Enter your password"),
});

export async function login(_: FormState, formData: FormData): Promise<FormState> {
  const parsed = loginSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { email, password } = parsed.data;

  // Brute-force protection: too many recent failures for this account or this IP locks sign-in briefly.
  const keys = [`acct:${email.toLowerCase()}`, `ip:${await clientIp()}`];
  const counts = await db
    .select({ key: loginAttempts.key, n: count() })
    .from(loginAttempts)
    .where(and(inArray(loginAttempts.key, keys), gt(loginAttempts.createdAt, new Date(Date.now() - LOCK_WINDOW_MS))))
    .groupBy(loginAttempts.key);
  const failuresFor = (k: string) => counts.find((c) => c.key === k)?.n ?? 0;
  if (failuresFor(keys[0]) >= MAX_FAILURES || failuresFor(keys[1]) >= MAX_IP_FAILURES) return { error: "Too many sign-in attempts. Please wait 15 minutes and try again." };

  const [user] = await db
    .select()
    .from(users)
    .where(or(eq(users.email, email), eq(users.username, email)))
    .limit(1);
  if (!user?.passwordHash || !(await bcrypt.compare(password, user.passwordHash))) {
    await db.insert(loginAttempts).values(keys.map((key) => ({ key })));
    // Generic message: don't reveal whether the account exists or how it signs in.
    return { error: "Wrong email or password (accounts created with Google: use Continue with Google)." };
  }
  if (user.suspendedAt) return { error: "This account has been suspended for breaking the community guidelines." };
  await db.delete(loginAttempts).where(eq(loginAttempts.key, keys[0]));
  await createSession(user.id, user.sessionVersion);
  redirect("/feed");
}

/** Invalidates every session of this account (all devices), then signs out here. */
export async function logoutEverywhere() {
  const user = await requireUser();
  await db.update(users).set({ sessionVersion: sql`${users.sessionVersion} + 1` }).where(eq(users.id, user.id));
  console.log(JSON.stringify({ audit: "logout_everywhere", userId: user.id, at: new Date().toISOString() }));
  await destroySession();
  redirect("/login");
}

export async function logout() {
  await destroySession();
  redirect("/");
}
