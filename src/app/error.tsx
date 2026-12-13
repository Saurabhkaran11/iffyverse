"use client";

export default function Error({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="flex min-h-[60vh] flex-col items-center justify-center gap-3 px-4 text-center">
      <h1 className="text-xl font-semibold">Something went wrong.</h1>
      <p className="text-sm text-zinc-500">Please try again. If it keeps happening, refresh the page.</p>
      <button className="btn-primary" onClick={reset}>Try again</button>
    </main>
  );
}
