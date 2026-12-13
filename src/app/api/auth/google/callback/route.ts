import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { decodeIdToken } from "arctic";
import { eq } from "drizzle-orm";
import { db, users } from "@/db";
import { createSession } from "@/lib/auth";
import { googleClient } from "@/lib/google";
import { slugifyUsername } from "@/lib/utils";

type GoogleClaims = { sub: string; email: string; email_verified?: boolean; name?: string; picture?: string };

export async function GET(req: Request) {
  const url = new URL(req.url);
  const fail = NextResponse.redirect(new URL("/login?error=google", req.url));
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const jar = await cookies();
  const storedState = jar.get("g_state")?.value;
  const verifier = jar.get("g_verifier")?.value;
  jar.delete("g_state");
  jar.delete("g_verifier");
  if (!code || !state || !verifier || state !== storedState) return fail;

  let claims: GoogleClaims;
  try {
    const tokens = await googleClient().validateAuthorizationCode(code, verifier);
    claims = decodeIdToken(tokens.idToken()) as GoogleClaims;
  } catch {
    return fail;
  }
  if (!claims.email || claims.email_verified === false) return fail;
  const email = claims.email.toLowerCase();

  let [user] = await db.select().from(users).where(eq(users.googleId, claims.sub)).limit(1);
  if (!user) {
    // Link to an existing account with the same verified email, or create a new one.
    [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);
    if (user) {
      await db.update(users).set({ googleId: claims.sub }).where(eq(users.id, user.id));
    } else {
      const base = slugifyUsername(email.split("@")[0]).padEnd(3, "0");
      let username = base;
      for (let i = 0; i < 20; i++) {
        const taken = await db.select({ id: users.id }).from(users).where(eq(users.username, username)).limit(1);
        if (!taken.length) break;
        username = `${base.slice(0, 15)}${Math.floor(1000 + Math.random() * 9000)}`;
      }
      [user] = await db
        .insert(users)
        .values({
          email,
          username,
          name: claims.name ?? username,
          avatarUrl: claims.picture ?? null,
          googleId: claims.sub,
        })
        .returning();
    }
  }
  await createSession(user.id, user.sessionVersion);
  return NextResponse.redirect(new URL("/feed", req.url));
}
