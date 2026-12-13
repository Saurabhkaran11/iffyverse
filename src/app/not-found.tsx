import Link from "next/link";

export default function NotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-3 px-4 text-center">
      <p className="text-5xl font-bold text-brand-300">404</p>
      <h1 className="text-xl font-semibold">This page drifted out of the iffyverse.</h1>
      <Link href="/" className="btn-primary mt-2">Go home</Link>
    </main>
  );
}
