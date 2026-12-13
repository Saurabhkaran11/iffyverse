import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { Logo } from "@/components/ui";
import { ThemeToggle } from "@/components/theme";

const PILLARS = [
  { title: "Simulate", body: "Upload any photo, ask “what if…”, and the PAN 2 world model renders what happens next. Then ask what happens after that.", accent: "from-brand-500 to-signal" },
  { title: "Share & discover", body: "Post your simulations, follow creators, like, comment and save. Explore what other people imagined.", accent: "from-blush to-brand-500" },
  { title: "Build worlds", body: "Universes keep your simulations and AI-written stories consistent with the rules you set.", accent: "from-brand-400 to-lilac" },
  { title: "Trade & collaborate", body: "Sell prints, commissions and services in the marketplace. Plan projects with your team in Work.", accent: "from-signal to-signal-strong" },
];

export default async function Home() {
  if (await getCurrentUser()) redirect("/feed");
  return (
    <main className="min-h-screen overflow-x-hidden">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5">
        <Logo />
        <nav className="flex items-center gap-2">
          <ThemeToggle />
          <Link href="/login" className="btn-ghost">Log in</Link>
          <Link href="/signup" className="btn-primary">Sign up free</Link>
        </nav>
      </header>

      <section className="mx-auto grid max-w-6xl items-center gap-10 px-5 pb-16 pt-10 md:grid-cols-[1.05fr_1fr] md:pt-20">
        <div className="animate-fade-up">
          <p className="chip-active min-h-7 w-fit px-3 text-xs">
            <span className="h-1.5 w-1.5 rounded-full bg-signal" aria-hidden />
            Powered by the PAN 2 world model
          </p>
          <h1 className="mt-5 text-5xl leading-[1.02] font-semibold tracking-tight text-white md:text-7xl">
            What if<span className="text-gradient">…?</span>
          </h1>
          <p className="mt-5 max-w-lg text-lg text-zinc-300">
            iffyverse is a social universe for exploring other possibilities. Turn a photo into a simulated future, share it, and discover what everyone else is imagining.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/signup" className="btn-primary min-h-12 px-6 text-base">Start simulating — free</Link>
            <Link href="/login" className="btn-secondary min-h-12 px-6 text-base">I have an account</Link>
          </div>
        </div>

        {/* Illustration of the idea (not real output): one frame, two possible futures. */}
        <div className="relative" aria-hidden>
          <div className="absolute -inset-10 rounded-full bg-[radial-gradient(closest-side,rgb(124_58_237/0.35),transparent)] blur-2xl" />
          <div className="relative space-y-3">
            <div className="hero p-3 md:p-3">
              <div className="aspect-video rounded-2xl" style={{ background: "linear-gradient(180deg,#1b1d45 0%,#2a2060 55%,#3b2a1e 56%,#2a1f17 100%)" }}>
                <div className="relative h-full">
                  <div className="absolute bottom-[44%] left-[30%] h-[18%] w-[9%] rounded-sm bg-signal/80" />
                  <div className="absolute bottom-[44%] left-[55%] h-[10%] w-[6%] rounded-full bg-blush/80" />
                  <div className="absolute bottom-[42%] left-[20%] h-[2%] w-[55%] rounded bg-zinc-400/50" />
                  <span className="absolute left-3 top-3 rounded-full bg-black/50 px-2 py-0.5 text-[11px] text-snow">Starting frame</span>
                </div>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              {["…the shelf tips forward?", "…a gust of wind hits?"].map((q, i) => (
                <div key={q} className="card p-2">
                  <div className="relative aspect-video overflow-hidden rounded-xl" style={{ background: "linear-gradient(180deg,#1b1d45 0%,#2a2060 55%,#3b2a1e 56%,#2a1f17 100%)" }}>
                    <div className={i ? "absolute bottom-[30%] left-[70%] h-[10%] w-[6%] rounded-full bg-blush/80" : "absolute bottom-[8%] left-[38%] h-[9%] w-[18%] rotate-[70deg] rounded-sm bg-signal/80"} />
                    <span className="absolute bottom-1.5 left-2 text-[10px] text-snow/80">▶ simulated</span>
                  </div>
                  <p className="mt-2 px-1 text-xs text-zinc-300">What if {q}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto grid max-w-6xl gap-4 px-5 pb-24 sm:grid-cols-2 lg:grid-cols-4" aria-label="What you can do">
        {PILLARS.map((f) => (
          <div key={f.title} className="card p-5">
            <div className={`h-1 w-10 rounded-full bg-gradient-to-r ${f.accent}`} aria-hidden />
            <h2 className="mt-4 text-lg font-semibold text-white">{f.title}</h2>
            <p className="mt-1.5 text-sm text-zinc-400">{f.body}</p>
          </div>
        ))}
      </section>

      <footer className="flex flex-wrap justify-center gap-4 border-t border-white/[0.06] py-8 text-xs text-zinc-500">
        <span>© {new Date().getFullYear()} iffyverse</span>
        <Link href="/terms" className="hover:text-zinc-300">Terms</Link>
        <Link href="/privacy" className="hover:text-zinc-300">Privacy</Link>
        <Link href="/guidelines" className="hover:text-zinc-300">Community guidelines</Link>
      </footer>
    </main>
  );
}
