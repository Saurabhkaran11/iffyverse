"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { FormError } from "@/components/ui";
import { cn } from "@/lib/utils";
import { Markdown } from "@/components/markdown";

const KINDS = [
  { id: "story", label: "Story" },
  { id: "character", label: "Character" },
  { id: "world", label: "Place / Lore" },
  { id: "idea", label: "Ideas" },
  { id: "poem", label: "Poem" },
] as const;

export function Generator({ universeId, enabled }: { universeId: string; enabled: boolean }) {
  const router = useRouter();
  const [kind, setKind] = useState<(typeof KINDS)[number]["id"]>("story");
  const [prompt, setPrompt] = useState("");
  const [output, setOutput] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function generate(e: React.FormEvent) {
    e.preventDefault();
    if (!prompt.trim() || busy) return;
    setBusy(true);
    setError(null);
    setOutput("");
    try {
      const res = await fetch("/api/studio/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ universeId, kind, prompt }),
      });
      if (!res.ok || !res.body) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error ?? "Generation failed.");
      }
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let text = "";
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        text += decoder.decode(value, { stream: true });
        const errIdx = text.indexOf("[[ERROR]]");
        if (errIdx >= 0) {
          setOutput(text.slice(0, errIdx).trim());
          setError(text.slice(errIdx + 9));
          continue;
        }
        setOutput(text);
      }
      if (!text.includes("[[ERROR]]")) {
        setPrompt("");
        router.refresh();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Generation failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card space-y-3">
      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="What to create">
        {KINDS.map((k) => (
          <button
            key={k.id}
            type="button"
            role="radio"
            aria-checked={kind === k.id}
            onClick={() => setKind(k.id)}
            className={cn(
              "rounded-full border px-3 py-1 text-sm transition",
              kind === k.id
                ? "border-brand-600 bg-brand-600 text-white"
                : "border-zinc-300 hover:border-brand-500 dark:border-zinc-700",
            )}
          >
            {k.label}
          </button>
        ))}
      </div>
      <form onSubmit={generate} className="space-y-3">
        <textarea
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          rows={3}
          maxLength={2000}
          className="input"
          placeholder={enabled ? "What should the AI create? e.g. A smuggler who trades in forgotten memories" : "AI generation is not configured on this site yet."}
          disabled={!enabled}
          aria-label="Prompt"
        />
        <FormError message={error} />
        <button className="btn-primary" disabled={!enabled || busy || !prompt.trim()}>
          {busy ? "Creating…" : "Generate"}
        </button>
      </form>
      {(output || busy) && (
        <div className="rounded-xl border border-brand-100 bg-brand-50/50 p-4 dark:border-brand-700/40 dark:bg-brand-700/10" aria-live="polite">
          {output ? (
            <Markdown>{output}</Markdown>
          ) : (
            <p className="animate-pulse text-sm text-zinc-500">Imagining…</p>
          )}
          {!busy && output && !error && <p className="mt-3 text-xs text-green-600">Saved to this universe.</p>}
        </div>
      )}
    </div>
  );
}
