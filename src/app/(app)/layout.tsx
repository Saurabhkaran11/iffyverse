import { ThemeToggle } from "@/components/theme";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { getBadges } from "@/lib/badges";
import { logout } from "@/app/actions/auth";
import { Avatar, Logo } from "@/components/ui";
import { BellLink, BottomNav, Icon, SideNav } from "@/components/nav";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const badges = await getBadges(user.id);

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-[90rem]">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-brand-600 focus:px-3 focus:py-2 focus:text-snow">
        Skip to content
      </a>
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-white/[0.06] px-4 py-5 md:flex">
        <Link href="/feed" className="mb-7 px-2" aria-label="iffyverse home">
          <Logo />
        </Link>
        <Link href="/studio" className="btn-primary mb-5 w-full">
          <Icon name="studio" />
          New what-if
        </Link>
        <SideNav initial={badges} />
        <div className="mt-auto space-y-1 border-t border-white/[0.06] pt-4">
          <Link href={`/u/${user.username}`} className="flex items-center gap-3 rounded-xl px-2 py-2 transition hover:bg-white/[0.05]">
            <Avatar user={user} size={36} />
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-white">{user.name}</p>
              <p className="truncate text-xs text-zinc-500">@{user.username}</p>
            </div>
          </Link>
          <div className="flex items-center gap-1">
            <Link href="/settings" className="btn-ghost flex-1 justify-start px-2 text-[13px]">
              Settings
            </Link>
            <form action={logout} className="flex-1">
              <button className="btn-ghost w-full justify-start px-2 text-[13px]">Log out</button>
            </form>
            <ThemeToggle />
          </div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex items-center justify-between border-b border-white/[0.06] bg-zinc-950/80 px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] backdrop-blur-xl md:hidden">
          <Link href="/feed" aria-label="iffyverse home">
            <Logo size="sm" />
          </Link>
          <div className="flex items-center gap-1.5">
            <ThemeToggle />
            <BellLink initial={badges} />
            <Link href="/settings" aria-label="Your account" className="rounded-full">
              <Avatar user={user} size={32} />
            </Link>
          </div>
        </header>
        <main id="main" className="flex-1 px-4 py-6 pb-28 md:px-8 md:py-8 md:pb-12 lg:px-10">{children}</main>
      </div>
      <BottomNav initial={badges} />
    </div>
  );
}
