"use client";

import { useOptimistic, useTransition } from "react";
import { toggleFollow } from "@/app/actions/social";

export function FollowButton({ targetId, following }: { targetId: string; following: boolean }) {
  const [pending, start] = useTransition();
  const [state, setState] = useOptimistic(following, (s) => !s);
  return (
    <button
      disabled={pending}
      className={state ? "btn-secondary" : "btn-primary"}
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
