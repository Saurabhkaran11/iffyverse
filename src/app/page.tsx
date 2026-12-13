import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";

const FEATURES = [
  { title: "What-if Simulator", body: "Upload a photo, ask \"what if…\", and the PAN 2 world model renders what happens next. Then ask what happens after that.", emoji: "🎬" },
  { title: "Community", body: "Post updates, follow people, like and comment. Your feed shows what your circle is up to.", emoji: "💬" },
  { title: "AI Studio", body: "Build fictional universes. AI writes stories, characters, places and ideas that stay consistent.", emoji: "✨" },
  { title: "Marketplace", body: "List things or services for sale, browse by category, and message sellers directly.", emoji: "🛍️" },
  { title: "Workspace", body: "Projects with a drag-and-drop task board, shared notes and teammates.", emoji: "🗂️" },
];

export default async function Home() {
  if (await getCurrentUser()) redirect("/feed");
  return (
    <main className="min-h-screen bg-gradient-to-br from-brand-50 via-white to-fuchsia-50 dark:from-zinc-950 dark:via-zinc-950 dark:to-brand-700/20">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5">
        <span className="text-xl font-bold tracking-tight">iffy<span className="text-brand-600">verse</span></span>
        <nav className="flex gap-2">
          <Link href="/login" className="btn-ghost">Log in</Link>
          <Link href="/signup" className="btn-primary">Sign up free</Link>
        </nav>
      </header>
      <section className="mx-auto max-w-4xl px-5 pb-16 pt-12 text-center md:pt-24">
        <h1 className="text-4xl font-bold tracking-tight md:text-6xl">
          One app for your people, <span className="bg-gradient-to-r from-brand-600 to-fuchsia-500 bg-clip-text text-transparent">ideas</span>, deals and work.
        </h1>
        <p className="mx-auto mt-5 max-w-2xl text-lg text-zinc-600 dark:text-zinc-400">
          iffyverse brings a social feed, an AI creative studio, a marketplace and a project workspace together under one account. It works on any phone, tablet or computer.
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link href="/signup" className="btn-primary px-6 py-3 text-base">Create your account</Link>
          <Link href="/login" className="btn-secondary px-6 py-3 text-base">I have an account</Link>
        </div>
      </section>
      <section className="mx-auto grid max-w-6xl gap-4 px-5 pb-24 sm:grid-cols-2 lg:grid-cols-5">
        {FEATURES.map((f) => (
          <div key={f.title} className="card">
            <div className="text-3xl" aria-hidden>{f.emoji}</div>
            <h2 className="mt-3 font-semibold">{f.title}</h2>
            <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">{f.body}</p>
          </div>
        ))}
      </section>
      <footer className="flex flex-wrap justify-center gap-4 pb-10 text-xs text-zinc-500">
        <span>© {new Date().getFullYear()} iffyverse</span>
        <Link href="/terms" className="hover:underline">Terms</Link>
        <Link href="/privacy" className="hover:underline">Privacy</Link>
        <Link href="/guidelines" className="hover:underline">Community guidelines</Link>
      </footer>
    </main>
  );
}
