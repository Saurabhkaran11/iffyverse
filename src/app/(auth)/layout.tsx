import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { Logo } from "@/components/ui";

export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  if (await getCurrentUser()) redirect("/feed");
  return (
    <main className="flex min-h-screen flex-col items-center justify-center px-4 py-10">
      <Link href="/" className="mb-8" aria-label="iffyverse home">
        <Logo />
      </Link>
      <div className="card w-full max-w-sm p-6 shadow-[var(--shadow-raised)] md:p-7">{children}</div>
      <p className="mt-6 max-w-sm text-center text-xs text-zinc-500">
        By continuing you agree to the <Link href="/terms" className="underline hover:text-zinc-300">Terms</Link>, <Link href="/privacy" className="underline hover:text-zinc-300">Privacy policy</Link> and{" "}
        <Link href="/guidelines" className="underline hover:text-zinc-300">Community guidelines</Link>.
      </p>
    </main>
  );
}
