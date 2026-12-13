"use client";

import { sendMessage } from "@/app/actions/market";
import { SubmitButton } from "@/components/submit-button";

export function MessageForm({ username }: { username: string }) {
  return (
    <form action={sendMessage.bind(null, username, null)} className="flex gap-2">
      <input
        name="body"
        className="input"
        placeholder="Write a message…"
        maxLength={2000}
        required
        autoComplete="off"
        aria-label="Message"
      />
      <SubmitButton pendingText="…">Send</SubmitButton>
    </form>
  );
}
