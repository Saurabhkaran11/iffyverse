"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

const ICONS: Record<string, React.ReactNode> = {
  feed: <path d="M3 10.5 12 3l9 7.5V21a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z" />,
  explore: <><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></>,
  studio: <path d="M12 3l1.9 4.6L18.5 9l-4.6 1.9L12 15.5l-1.9-4.6L5.5 9l4.6-1.4zM19 15l.9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9z" />,
  market: <><path d="M3 9l1.5-5h15L21 9" /><path d="M4 9v11h16V9" /><path d="M9 20v-6h6v6" /></>,
  messages: <path d="M4 4h16v12H8l-4 4z" />,
  work: <><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M8 9h8M8 13h5" /></>,
  bell: <><path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9" /><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" /></>,
};

export type Badges = { messages: number; notifications: number };

// One shared poller for every badge on the page (side nav, bottom nav, bell).
let shared: Badges | null = null;
const listeners = new Set<(b: Badges) => void>();
let timer: ReturnType<typeof setInterval> | null = null;
let inflight: Promise<void> | null = null;
function refreshBadges() {
  if (document.visibilityState !== "visible" || inflight) return inflight;
  inflight = (async () => {
    const res = await fetch("/api/badges", { cache: "no-store" }).catch(() => null);
    if (res?.ok) {
      shared = await res.json();
      listeners.forEach((l) => l(shared!));
    }
  })().finally(() => (inflight = null));
  return inflight;
}

/** Keeps unread counts current while the tab is visible; refreshes on navigation and when the tab returns. */
export function useBadges(initial: Badges) {
  const [badges, setBadges] = useState(shared ?? initial);
  const path = usePathname();
  useEffect(() => {
    listeners.add(setBadges);
    if (!timer) {
      timer = setInterval(refreshBadges, 15000);
      document.addEventListener("visibilitychange", refreshBadges);
    }
    return () => {
      listeners.delete(setBadges);
      if (!listeners.size && timer) {
        clearInterval(timer);
        timer = null;
        document.removeEventListener("visibilitychange", refreshBadges);
      }
    };
  }, []);
  useEffect(() => {
    refreshBadges();
  }, [path]);
  return badges;
}

function Count({ n }: { n: number }) {
  if (n <= 0) return null;
  return (
    <span className="ml-auto min-w-5 rounded-full bg-brand-500 px-1.5 text-center text-[11px] leading-5 font-semibold text-white shadow-[0_0_12px_rgb(139_92_246/0.6)]" aria-label={`${n} unread`}>
      {n > 99 ? "99+" : n}
    </span>
  );
}

export const NAV = [
  { href: "/feed", label: "Feed", icon: "feed" },
  { href: "/explore", label: "Explore", icon: "explore" },
  { href: "/studio", label: "Studio", icon: "studio" },
  { href: "/market", label: "Market", icon: "market" },
  { href: "/messages", label: "Messages", icon: "messages" },
  { href: "/work", label: "Work", icon: "work" },
];

export function Icon({ name }: { name: string }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {ICONS[name]}
    </svg>
  );
}

const SIDE = [...NAV.slice(0, 5), { href: "/notifications", label: "Notifications", icon: "bell" }, NAV[5]];

export function SideNav({ initial }: { initial: Badges }) {
  const path = usePathname();
  const badges = useBadges(initial);
  return (
    <nav className="flex flex-col gap-1" aria-label="Main">
      {SIDE.map((item) => {
        const active = path.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition",
              active ? "bg-white/[0.06] text-white" : "text-zinc-400 hover:bg-white/[0.04] hover:text-white",
            )}
          >
            {active && <span className="absolute inset-y-2 left-0 w-[3px] rounded-full bg-gradient-to-b from-brand-400 to-signal" aria-hidden />}
            <Icon name={item.icon} />
            {item.label}
            {item.icon === "messages" && <Count n={badges.messages} />}
            {item.icon === "bell" && <Count n={badges.notifications} />}
          </Link>
        );
      })}
    </nav>
  );
}

export function BottomNav({ initial }: { initial: Badges }) {
  const path = usePathname();
  const { messages: unread } = useBadges(initial);
  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-30 flex justify-around border-t border-white/[0.06] bg-zinc-950/85 px-1 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden">
      {NAV.map((item) => {
        const active = path.startsWith(item.href);
        const studio = item.icon === "studio";
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "relative flex min-h-14 flex-1 flex-col items-center justify-center gap-1 text-[10px] font-medium",
              active ? "text-white" : "text-zinc-500",
            )}
          >
            <span
              className={cn(
                "flex items-center justify-center rounded-xl transition",
                studio ? "h-8 w-11 bg-gradient-to-br from-brand-500 to-brand-700 text-white shadow-[0_6px_16px_-6px_rgb(139_92_246/0.9)]" : "h-7 w-10",
                active && !studio && "bg-white/[0.08]",
              )}
            >
              <Icon name={item.icon} />
            </span>
            {item.label}
            {item.icon === "messages" && unread > 0 && (
              <span className="absolute right-[22%] top-2 h-2 w-2 rounded-full bg-brand-400 ring-2 ring-zinc-950" aria-label={`${unread} unread`} />
            )}
          </Link>
        );
      })}
    </nav>
  );
}

/** Mobile header bell with unread notifications. */
export function BellLink({ initial }: { initial: Badges }) {
  const { notifications } = useBadges(initial);
  return (
    <Link href="/notifications" aria-label={`Notifications${notifications ? `, ${notifications} unread` : ""}`} className="relative flex h-10 w-10 items-center justify-center rounded-full text-zinc-300 hover:bg-white/[0.06]">
      <Icon name="bell" />
      {notifications > 0 && <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-brand-400 ring-2 ring-zinc-950" />}
    </Link>
  );
}
