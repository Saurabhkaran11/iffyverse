"use client";

import { useOptimistic, useTransition } from "react";
import { toggleFollow } from "@/app/actions/social";

export function FollowButton({ targetId, following, compact }: { targetId: string; following: boolean; compact?: boolean }) {
  const [pending, start] = useTransition();
  const [state, setState] = useOptimistic(following, (s) => !s);
  return (
    <button
      disabled={pending}
      className={`${state ? "btn-secondary" : "btn-primary"} ${compact ? "min-h-8 px-3 text-xs" : ""}`}
      aria-pressed={state}
      onClick={() =>
        start(async () => {
          setState(null);
          await toggleFollow(targetId);
        })
      }
    >
      {state ? "Following" : "Follow"}
    </button>
  );
}
