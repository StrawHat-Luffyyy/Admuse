"use client";

import { Check, LoaderCircle, RotateCcw, Scaling } from "lucide-react";
import Link from "next/link";
import { useStart } from "@/components/studio/use-start";
import { Button, buttonVariants } from "@/components/ui/button";
import type { ActionState } from "@/lib/action-state";
import { cn } from "@/lib/cn";
import type { UpscaleView } from "@/lib/data/types";

type UpscaleRowProps = {
  view: UpscaleView;
  /** Starts the paid upscale. Leave it out when the plan doesn't include one. */
  onUpscale?: () => Promise<ActionState>;
  /** Shows the way to the plans, when the plan doesn't include upscaling and the reader may buy one that does. */
  canUpgrade?: boolean;
};

/** With spaces that don't break, so a size stays on one line. */
function pixels({ width, height }: { width: number; height: number }): string {
  return `${width}\u00a0×\u00a0${height}`;
}

/** How large the download is, and the way to have AI make it larger. */
export function UpscaleRow({ view, onUpscale, canUpgrade }: UpscaleRowProps) {
  const { start, starting, error } = useStart(onUpscale);
  const size = `${pixels(view.now)}\u00a0px`;

  if (!onUpscale) {
    return (
      <Row text={"to" in view ? `${size}. A paid plan can upscale it to ${pixels(view.to)}.` : `${size}. Upscaling needs a paid plan.`}>
        {canUpgrade && (
          <Link href="/pricing" className={cn(buttonVariants({ variant: "secondary" }), "px-4")}>
            See plans
          </Link>
        )}
      </Row>
    );
  }
  const working = <Row icon={<LoaderCircle className="size-4.5 animate-spin motion-reduce:animate-none" aria-hidden />} text="Upscaling. You can still download the original." />;
  if ("jobId" in view) return working;
  if (view.status === "ready") return <Row icon={<Check className="size-4.5" aria-hidden />} text={`Upscaled to ${size}.`} />;
  if (starting) return working;

  const failed = view.status === "failed";
  return (
    <Row text={error ?? (failed ? view.error : `${size}. AI can make it ${pixels(view.to)}. Uses 1 generation, once.`)}>
      <Button variant="secondary" icon={failed ? RotateCcw : Scaling} onClick={start} className="px-4">
        {failed ? "Try again" : "Upscale"}
      </Button>
    </Row>
  );
}

function Row({ icon, text, children }: { icon?: React.ReactNode; text: string; children?: React.ReactNode }) {
  return (
    <div role="status" className="flex min-h-12 w-full shrink-0 items-center justify-between gap-3">
      <p className="flex min-w-0 flex-1 items-center gap-2 text-body-sm text-muted">
        {icon}
        {text}
      </p>
      {children}
    </div>
  );
}
