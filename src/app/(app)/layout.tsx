import Link from "next/link";
import { and, count, eq, isNull } from "drizzle-orm";
import { db, messages } from "@/db";
import { requireUser } from "@/lib/auth";
import { logout } from "@/app/actions/auth";
import { Avatar } from "@/components/ui";
import { BottomNav, SideNav } from "@/components/nav";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const [{ value: unread }] = await db
    .select({ value: count() })
    .from(messages)
    .where(and(eq(messages.recipientId, user.id), isNull(messages.readAt)));

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-6xl">
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col border-r border-zinc-200 p-4 md:flex dark:border-zinc-800">
        <Link href="/feed" className="mb-6 px-3 text-xl font-bold tracking-tight">
          iffy<span className="text-brand-600">verse</span>
        </Link>
        <SideNav unread={unread} />
        <div className="mt-auto space-y-1 border-t border-zinc-200 pt-4 dark:border-zinc-800">
          <Link href={`/u/${user.username}`} className="flex items-center gap-3 rounded-xl px-3 py-2 hover:bg-zinc-100 dark:hover:bg-zinc-800">
            <Avatar user={user} size={32} />
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{user.name}</p>
              <p className="truncate text-xs text-zinc-500">@{user.username}</p>
            </div>
          </Link>
          <Link href="/settings" className="block rounded-xl px-3 py-2 text-sm text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800">
            Settings
          </Link>
          <form action={logout}>
            <button className="w-full rounded-xl px-3 py-2 text-left text-sm text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800">
              Log out
            </button>
          </form>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex items-center justify-between border-b border-zinc-200 bg-white/90 px-4 py-3 backdrop-blur md:hidden dark:border-zinc-800 dark:bg-zinc-950/90">
          <Link href="/feed" className="text-lg font-bold tracking-tight">
            iffy<span className="text-brand-600">verse</span>
          </Link>
          <Link href="/settings" aria-label="Your account">
            <Avatar user={user} size={30} />
          </Link>
        </header>
        <main className="flex-1 px-4 py-6 pb-24 md:px-8 md:pb-10">{children}</main>
      </div>
      <BottomNav unread={unread} />
    </div>
  );
}
