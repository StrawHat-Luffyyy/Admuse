"use client";

import { LoaderCircle, RotateCcw, Sparkles } from "lucide-react";
import { useStart } from "@/components/studio/use-start";
import { Button } from "@/components/ui/button";
import { ImageTile } from "@/components/ui/image-tile";
import { Skeleton } from "@/components/ui/skeleton";
import type { ActionState } from "@/lib/action-state";
import type { FillRatio } from "@/lib/aspect";
import { cn } from "@/lib/cn";
import type { ImageRef, SizeView } from "@/lib/data/types";

// The square ad sits in the middle, and AI paints the rest.
const FRAME: Record<FillRatio, { shape: string; ad: string; where: string }> = {
  "16:9": { shape: "aspect-video", ad: "h-full", where: "on both sides" },
  "9:16": { shape: "aspect-[9/16]", ad: "w-full", where: "above and below" },
};

type ExtendFrameProps = {
  ratio: FillRatio;
  /** The square ad. */
  image: ImageRef;
  /** Limits how large the frame gets. */
  className?: string;
  view: Exclude<SizeView, { status: "ready" }>;
  /** Starts the paid fill. Only a press does, never a look at the size. */
  onExtend?: () => Promise<ActionState>;
};

/** 16:9 or 9:16 before its picture exists: not made yet, being made, or failed. */
export function ExtendFrame({ ratio, image, className, view, onExtend }: ExtendFrameProps) {
  const { start, starting, error } = useStart(onExtend);
  const working = starting || view.status === "queued" || view.status === "running";
  const failed = view.status === "failed";
  const { shape, ad, where } = FRAME[ratio];

  return (
    <div className="grid w-full gap-4">
      <div className={cn("relative mx-auto flex w-full items-center justify-center overflow-hidden rounded-lg bg-subtle", shape, className)}>
        {working && <Skeleton className="absolute inset-0 rounded-none" />}
        <ImageTile src={image.src} alt={image.alt} sizes="260px" className={cn("aspect-square rounded-none", ad)} />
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
              {error ?? (failed ? view.error : `AI paints more of the scene ${where}. Uses 1 generation, once.`)}
            </p>
            <Button variant="action" icon={failed ? RotateCcw : Sparkles} onClick={start} disabled={!onExtend} className="px-4">
              {failed ? "Try again" : `Extend to ${ratio}`}
            </Button>
          </>
        )}
      </div>
    </div>
  );
}
