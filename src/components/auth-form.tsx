"use client";

import Link from "next/link";
import { useActionState } from "react";
import { login, signup } from "@/app/actions/auth";
import { FormError } from "@/components/ui";

export function AuthForm({
  mode,
  googleEnabled,
  oauthError,
}: {
  mode: "login" | "signup";
  googleEnabled: boolean;
  oauthError?: string;
}) {
  const [state, action, pending] = useActionState(mode === "login" ? login : signup, undefined);
  const isSignup = mode === "signup";

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold">{isSignup ? "Create your account" : "Welcome back"}</h1>
        <p className="text-sm text-zinc-500">
          {isSignup ? "One account for the whole iffyverse." : "Log in to continue."}
        </p>
      </div>

      {googleEnabled && (
        <>
          <a href="/api/auth/google" className="btn-secondary w-full">
            <svg width="16" height="16" viewBox="0 0 48 48" aria-hidden>
              <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3 0 5.8 1.1 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/>
              <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3 0 5.8 1.1 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/>
              <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/>
              <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/>
            </svg>
            Continue with Google
          </a>
          <div className="flex items-center gap-3 text-xs text-zinc-400">
            <div className="h-px flex-1 bg-zinc-200 dark:bg-zinc-800" /> or <div className="h-px flex-1 bg-zinc-200 dark:bg-zinc-800" />
          </div>
        </>
      )}

      <form action={action} className="space-y-3">
        {isSignup && (
          <>
            <div>
              <label className="label" htmlFor="name">Name</label>
              <input className="input" id="name" name="name" autoComplete="name" required />
            </div>
            <div>
              <label className="label" htmlFor="username">Username</label>
              <input className="input" id="username" name="username" autoComplete="username" required pattern="[A-Za-z0-9_]{3,20}" />
            </div>
          </>
        )}
        <div>
          <label className="label" htmlFor="email">{isSignup ? "Email" : "Email or username"}</label>
          <input className="input" id="email" name="email" type={isSignup ? "email" : "text"} autoComplete="email" required />
        </div>
        <div>
          <label className="label" htmlFor="password">Password</label>
          <input
            className="input"
            id="password"
            name="password"
            type="password"
            autoComplete={isSignup ? "new-password" : "current-password"}
            minLength={isSignup ? 8 : undefined}
            required
          />
        </div>
        <FormError message={state?.error ?? oauthError} />
        <button type="submit" className="btn-primary w-full" disabled={pending}>
          {pending ? "Please wait…" : isSignup ? "Create account" : "Log in"}
        </button>
      </form>

      <p className="text-center text-sm text-zinc-500">
        {isSignup ? "Already have an account? " : "New here? "}
        <Link href={isSignup ? "/login" : "/signup"} className="font-medium text-brand-600 hover:underline">
          {isSignup ? "Log in" : "Create an account"}
        </Link>
      </p>
    </div>
  );
}
