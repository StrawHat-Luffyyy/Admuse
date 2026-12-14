"use client";

import { RotateCcw, TriangleAlert } from "lucide-react";
import { StudioPanel } from "@/components/studio/studio-panel";
import { Button } from "@/components/ui/button";

export default function StudioError({ retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <StudioPanel aria-label="Error" className="lg:col-span-2">
      <div role="alert" className="m-auto flex max-w-sm flex-col items-center gap-4 py-16 text-center">
        <TriangleAlert className="size-10 text-danger" aria-hidden />
        <h1 className="font-display text-h2">The studio didn&apos;t load</h1>
        <p className="text-body-sm text-muted">Nothing was charged. Try again in a moment.</p>
        <Button variant="secondary" icon={RotateCcw} onClick={() => retry()}>
          Try again
        </Button>
      </div>
    </StudioPanel>
  );
}
