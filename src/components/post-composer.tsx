"use client";

import { useActionState, useState } from "react";
import { createPost } from "@/app/actions/social";
import { Avatar, FormError } from "@/components/ui";

export function PostComposer({ user }: { user: { name: string; avatarUrl: string | null } }) {
  const [showImage, setShowImage] = useState(false);
  const [length, setLength] = useState(0);
  const [state, action, pending] = useActionState(async (prev: unknown, fd: FormData) => {
    const res = await createPost(prev, fd);
    if (res.ok) {
      setShowImage(false);
      setLength(0);
    }
    return res;
  }, undefined);

  return (
    <form action={action} className="card space-y-3">
      <div className="flex gap-3">
        <Avatar user={user} />
        <textarea
          name="body"
          rows={3}
          maxLength={1000}
          onChange={(e) => setLength(e.target.value.length)}
          placeholder="What's happening in your universe?"
          className="w-full resize-none bg-transparent pt-2 text-sm outline-none placeholder:text-zinc-400"
          aria-label="Post text"
        />
      </div>
      {showImage && <input name="imageUrl" className="input" placeholder="https://… image link" aria-label="Image link" />}
      <FormError message={state?.error} />
      <div className="flex items-center justify-between border-t border-zinc-100 pt-3 dark:border-zinc-800">
        <button type="button" className="btn-ghost text-xs" onClick={() => setShowImage((v) => !v)}>
          {showImage ? "Remove image" : "Add image"}
        </button>
        <div className="flex items-center gap-3">
          <span className="text-xs text-zinc-400">{length}/1000</span>
          <button className="btn-primary" disabled={pending || length === 0}>
            {pending ? "Posting…" : "Post"}
          </button>
        </div>
      </div>
    </form>
  );
}
