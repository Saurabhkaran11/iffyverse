"use client";

import { useSyncExternalStore } from "react";
import { cn } from "@/lib/utils";

/** Theme preference lives in localStorage; the <head> script in layout.tsx applies it before paint. */
export type ThemePref = "light" | "dark" | "system";
const KEY = "iffy-theme";
const EVENT = "iffy-theme-change";

function resolve(pref: ThemePref): "light" | "dark" {
  if (pref !== "system") return pref;
  return window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
}

function apply(pref: ThemePref) {
  const theme = resolve(pref);
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", theme === "light" ? "#f4f4fb" : "#08081a");
}

function read(): ThemePref {
  try {
    const v = localStorage.getItem(KEY);
    return v === "light" || v === "system" ? v : "dark";
  } catch {
    return "dark";
  }
}

function setTheme(pref: ThemePref) {
  try {
    localStorage.setItem(KEY, pref);
  } catch {
    /* private mode: the choice still applies for this page */
  }
  apply(pref);
  window.dispatchEvent(new Event(EVENT));
}

function subscribe(onChange: () => void) {
  const media = window.matchMedia("(prefers-color-scheme: light)");
  const sync = () => {
    apply(read());
    onChange();
  };
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", sync); // another tab changed it
  media.addEventListener("change", sync); // the device switched while on "system"
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("storage", sync);
    media.removeEventListener("change", sync);
  };
}

const snapshot = () => `${read()}:${resolve(read())}`;
const serverSnapshot = () => "dark:dark";

function useTheme() {
  const [pref, theme] = useSyncExternalStore(subscribe, snapshot, serverSnapshot).split(":") as [ThemePref, "light" | "dark"];
  return { pref, theme };
}

const Sun = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
  </svg>
);
const Moon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z" />
  </svg>
);

/** One-tap switch between light and dark. */
export function ThemeToggle({ className }: { className?: string }) {
  const { theme } = useTheme();
  const next = theme === "dark" ? "light" : "dark";
  return (
    <button
      type="button"
      onClick={() => setTheme(next)}
      aria-label={`Switch to ${next} theme`}
      title={`Switch to ${next} theme`}
      className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-zinc-300 transition hover:bg-white/[0.06] hover:text-white", className)}
    >
      {theme === "dark" ? <Sun /> : <Moon />}
    </button>
  );
}

/** Light / Dark / System, for Settings. */
export function ThemePicker() {
  const { pref } = useTheme();
  const options: { value: ThemePref; label: string }[] = [
    { value: "light", label: "Light" },
    { value: "dark", label: "Dark" },
    { value: "system", label: "Match device" },
  ];
  return (
    <div role="radiogroup" aria-label="Theme" className="inline-flex gap-1 rounded-[var(--radius-control)] border border-white/10 bg-white/[0.03] p-1">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={pref === o.value}
          onClick={() => setTheme(o.value)}
          className={cn(
            "min-h-9 rounded-[0.625rem] px-3 text-sm transition",
            pref === o.value ? "bg-brand-500/20 font-medium text-white ring-1 ring-brand-500/50" : "text-zinc-400 hover:text-white",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
