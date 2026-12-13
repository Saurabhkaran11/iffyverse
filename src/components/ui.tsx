import Link from "next/link";
import { cn } from "@/lib/utils";

export function Avatar({
  user,
  size = 40,
}: {
  user: { name: string; avatarUrl: string | null };
  size?: number;
}) {
  const initials = user.name
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
  if (user.avatarUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={user.avatarUrl}
        alt={user.name}
        width={size}
        height={size}
        className="shrink-0 rounded-full object-cover ring-1 ring-white/10"
        style={{ width: size, height: size }}
      />
    );
  }
  return (
    <div
      aria-hidden
      className="flex shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-brand-500 via-fuchsia-500 to-signal font-semibold text-white ring-1 ring-white/10"
      style={{ width: size, height: size, fontSize: size * 0.38 }}
    >
      {initials || "?"}
    </div>
  );
}

/** Brand mark: an orbit (the "universe") around a spark (the "what if"). */
export function Logo({ size = "md" }: { size?: "sm" | "md" }) {
  const px = size === "sm" ? 26 : 30;
  return (
    <span className="inline-flex items-center gap-2">
      <svg width={px} height={px} viewBox="0 0 32 32" aria-hidden>
        <defs>
          <linearGradient id={`iv-g-${size}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#a78bfa" />
            <stop offset="1" stopColor="#22d3ee" />
          </linearGradient>
        </defs>
        <circle cx="16" cy="16" r="15" fill="#13142a" stroke={`url(#iv-g-${size})`} strokeOpacity=".5" />
        <ellipse cx="16" cy="16" rx="12" ry="5" fill="none" stroke={`url(#iv-g-${size})`} strokeWidth="1.6" transform="rotate(-28 16 16)" />
        <path d="M16 9.5l1.6 4.9 4.9 1.6-4.9 1.6L16 22.5l-1.6-4.9L9.5 16l4.9-1.6z" fill={`url(#iv-g-${size})`} />
      </svg>
      <span className={cn("font-semibold tracking-tight", size === "sm" ? "text-lg" : "text-xl")}>
        iffy<span className="text-gradient">verse</span>
      </span>
    </span>
  );
}

export function PageHeader({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-[1.75rem] leading-tight font-semibold tracking-tight text-white md:text-3xl">{title}</h1>
        {subtitle && <p className="mt-1.5 text-sm text-zinc-400 md:text-[15px]">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

export function EmptyState({
  title,
  body,
  href,
  cta,
  icon = "✦",
}: {
  title: string;
  body: string;
  href?: string;
  cta?: string;
  icon?: React.ReactNode;
}) {
  return (
    <div className="card flex flex-col items-center px-6 py-14 text-center">
      <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl border border-brand-500/30 bg-brand-500/10 text-xl text-brand-300" aria-hidden>
        {icon}
      </div>
      <p className="text-base font-semibold text-white">{title}</p>
      <p className="mt-1.5 max-w-sm text-sm text-zinc-400">{body}</p>
      {href && cta && (
        <Link href={href} className="btn-primary mt-4">
          {cta}
        </Link>
      )}
    </div>
  );
}

export function FormError({ message }: { message?: string | null }) {
  if (!message) return null;
  return (
    <p role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-200">
      {message}
    </p>
  );
}

export function Badge({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border border-brand-500/30 bg-brand-500/15 px-2 py-0.5 text-xs font-medium text-brand-200",
        className,
      )}
    >
      {children}
    </span>
  );
}

/** Placeholder blocks shown while content loads (never a fake result). */
export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("skeleton", className)} aria-hidden />;
}
