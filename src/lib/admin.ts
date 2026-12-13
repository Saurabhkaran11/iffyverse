import "server-only";
import type { User } from "@/db";

/** Moderators are listed server-side in ADMIN_USERNAMES (comma-separated). Never decided by the client. */
export function isAdmin(user: Pick<User, "username"> | null) {
  if (!user) return false;
  const list = (process.env.ADMIN_USERNAMES ?? "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
  return list.includes(user.username.toLowerCase());
}
