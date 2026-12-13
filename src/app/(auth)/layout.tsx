import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";

export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  if (await getCurrentUser()) redirect("/feed");
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-br from-brand-50 via-white to-fuchsia-50 px-4 py-10 dark:from-zinc-950 dark:via-zinc-950 dark:to-brand-700/20">
      <Link href="/" className="mb-8 text-2xl font-bold tracking-tight">
        iffy<span className="text-brand-600">verse</span>
      </Link>
      <div className="card w-full max-w-sm p-6">{children}</div>
      <p className="mt-6 max-w-sm text-center text-xs text-zinc-500">
        By continuing you agree to the <Link href="/terms" className="underline">Terms</Link>, <Link href="/privacy" className="underline">Privacy policy</Link> and{" "}
        <Link href="/guidelines" className="underline">Community guidelines</Link>.
      </p>
    </main>
  );
}
