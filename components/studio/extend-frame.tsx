"use client";

import { LoaderCircle, RotateCcw, Sparkles } from "lucide-react";
import { unstable_rethrow } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { ImageTile } from "@/components/ui/image-tile";
import { Skeleton } from "@/components/ui/skeleton";
import type { ActionState } from "@/lib/action-state";
import type { ImageRef, SizeView } from "@/lib/data/types";

type ExtendFrameProps = {
  /** The square ad, shown in the middle of the wide frame. */
  image: ImageRef;
  view: Exclude<SizeView, { status: "ready" }>;
  /** Starts the paid fill. Only a press does, never a look at the size. */
  onExtend?: () => Promise<ActionState>;
};

/** The 16:9 size before its picture exists: not made yet, being made, or failed. */
export function ExtendFrame({ image, view, onExtend }: ExtendFrameProps) {
  const [error, setError] = useState<string>();
  const [starting, startExtend] = useTransition();
  const working = starting || view.status === "queued" || view.status === "running";
  const failed = view.status === "failed";

  function extend() {
    if (!onExtend) return;
    setError(undefined);
    startExtend(async () => {
      try {
        setError((await onExtend()).error);
      } catch (failure) {
        unstable_rethrow(failure);
        setError("That didn't go through. Try again.");
      }
    });
  }

  return (
    <div className="grid w-full gap-4">
      <div className="relative flex aspect-video justify-center overflow-hidden rounded-lg bg-subtle">
        {working && <Skeleton className="absolute inset-0 rounded-none" />}
        <ImageTile src={image.src} alt={image.alt} sizes="260px" className="aspect-square h-full rounded-none" />
      </div>
      <div role="status" className="flex flex-wrap items-center justify-between gap-3">
        {working ? (
          <p className="flex items-center gap-2 text-body-sm text-muted">
            <LoaderCircle className="size-4.5 animate-spin motion-reduce:animate-none" aria-hidden />
            Extending the scene. Usually about 10 seconds.
          </p>
        ) : (
          <>
            <p className="min-w-40 flex-1 text-body-sm text-muted">
              {error ?? (failed ? view.error : "AI paints more of the scene on both sides. Uses 1 generation, once.")}
            </p>
            <Button variant="action" icon={failed ? RotateCcw : Sparkles} onClick={extend} disabled={!onExtend} className="px-4">
              {failed ? "Try again" : "Extend to 16:9"}
            </Button>
          </>
        )}
      </div>
    </div>
  );
}
