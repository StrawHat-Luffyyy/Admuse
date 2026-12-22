"use client";

import { unstable_rethrow } from "next/navigation";
import { useState, useTransition } from "react";
import type { ActionState } from "@/lib/action-state";

/** Runs a paid action from a button press, and keeps the reason when it is refused. */
export function useStart(run?: () => Promise<ActionState>): { start: () => void; starting: boolean; error?: string } {
  const [error, setError] = useState<string>();
  const [starting, startTransition] = useTransition();

  function start() {
    if (!run) return;
    setError(undefined);
    startTransition(async () => {
      try {
        setError((await run()).error);
      } catch (failure) {
        unstable_rethrow(failure);
        setError("That didn't go through. Try again.");
      }
    });
  }

  return { start, starting, error };
}
