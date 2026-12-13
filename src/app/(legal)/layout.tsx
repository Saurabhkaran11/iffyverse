import Link from "next/link";
import { Logo } from "@/components/ui";

export default function LegalLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-2xl px-5 py-10">
      <Link href="/" aria-label="iffyverse home">
        <Logo />
      </Link>
      <article className="mt-8 space-y-4 text-[15px] leading-relaxed text-zinc-300 [&_h1]:text-3xl [&_h1]:font-semibold [&_h1]:text-white [&_h2]:mt-8 [&_h2]:text-lg [&_h2]:font-semibold [&_h2]:text-white [&_a]:text-brand-300 [&_li]:ml-5 [&_li]:list-disc">
        {children}
      </article>
      <LegalFooter />
    </div>
  );
}

export function LegalFooter() {
  return (
    <nav aria-label="Legal" className="mt-12 flex flex-wrap gap-4 border-t border-zinc-200 pt-6 text-sm text-zinc-500 dark:border-zinc-800">
      <Link href="/terms" className="hover:underline">Terms</Link>
      <Link href="/privacy" className="hover:underline">Privacy</Link>
      <Link href="/guidelines" className="hover:underline">Community guidelines</Link>
    </nav>
  );
}
