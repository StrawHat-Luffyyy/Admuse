"use client";

import { Crop, Download, Image as ImageIcon, Pencil } from "lucide-react";
import { AspectToggle } from "@/components/ui/aspect-toggle";
import { Barcode } from "@/components/ui/barcode";
import { Button, buttonVariants } from "@/components/ui/button";
import { VariationTile } from "@/components/studio/variation-tile";
import { VersionStrip } from "@/components/studio/version-strip";
import { cn } from "@/lib/cn";
import type { AspectRatio, Variation } from "@/lib/data/types";

const ASPECT_CLASS: Record<AspectRatio, string> = {
  "1:1": "aspect-square",
  "4:5": "aspect-[4/5]",
  "16:9": "aspect-video",
};

type PreviewPanelProps = {
  /** The ad shown large, or null before the chat has any. */
  current: Variation | null;
  /** Its siblings from the same reply, shown as thumbnails. */
  siblings: Variation[];
  /** The versions of the ad shown large. They take the siblings' place once there are two. */
  versions: Variation[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  /** Makes the ad shown large again, when it failed. */
  onRetry?: () => void;
  /** Starts an edit of the ad shown large. */
  onEdit?: () => void;
  ratio: AspectRatio;
  onRatioChange: (ratio: AspectRatio) => void;
  resizeOpen: boolean;
  onResizeToggle: () => void;
};

/** The selected ad, large, with its sizes and download. */
export function PreviewPanel({
  current,
  siblings,
  versions,
  selectedId,
  onSelect,
  onRetry,
  onEdit,
  ratio,
  onRatioChange,
  resizeOpen,
  onResizeToggle,
}: PreviewPanelProps) {
  const ready = current?.status === "succeeded";
  const download = ready ? current.downloads?.[ratio] : undefined;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto">
      <div className="flex items-start gap-3">
        <div className="flex min-h-0 min-w-0 flex-1 justify-center">
          {current ? (
            <VariationTile
              variation={current}
              index={Math.max(1, siblings.indexOf(current) + 1)}
              size="lg"
              onRetry={onRetry}
              sizes="(min-width: 1024px) 440px, 100vw"
              className={cn("max-h-full w-full transition-[aspect-ratio] duration-200", ASPECT_CLASS[ratio])}
            />
          ) : (
            <EmptyPreview className={ASPECT_CLASS[ratio]} />
          )}
        </div>
        <Barcode orientation="vertical" className="h-48 w-4 shrink-0 max-sm:hidden" />
      </div>

      {versions.length > 1 && <VersionStrip versions={versions} selectedId={selectedId} onSelect={onSelect} />}

      {versions.length <= 1 && siblings.length > 1 && (
        <div
          role="group"
          aria-label="Variations"
          className={cn("grid shrink-0 gap-3 pr-7 max-sm:pr-0", siblings.length > 3 ? "grid-cols-4" : "grid-cols-3")}
        >
          {siblings.map((variation, i) => (
            <VariationTile
              key={variation.id}
              variation={variation}
              index={i + 1}
              selected={variation.id === selectedId}
              onSelect={variation.status === "succeeded" ? () => onSelect(variation.id) : undefined}
              sizes="120px"
              className="aspect-square"
            />
          ))}
        </div>
      )}

      {resizeOpen && (
        <AspectToggle value={ratio} onChange={onRatioChange} label="Ad size" disabled={!ready} className="shrink-0 pr-7 max-sm:pr-0" />
      )}

      <div className="mt-auto flex shrink-0 flex-wrap gap-3">
        <Button variant="secondary" icon={Pencil} onClick={onEdit} disabled={!ready || !onEdit}>
          Edit
        </Button>
        <Button variant="secondary" icon={Crop} onClick={onResizeToggle} aria-pressed={resizeOpen} disabled={!ready} className={cn(resizeOpen && "bg-subtle")}>
          Resize
        </Button>
        {download ? (
          <a href={download} download className={cn(buttonVariants({ variant: "action" }), "sm:ml-auto")}>
            <Download aria-hidden />
            Download
          </a>
        ) : (
          <Button variant="action" icon={Download} disabled className="sm:ml-auto">
            Download
          </Button>
        )}
      </div>
    </div>
  );
}

export function EmptyPreview({ className }: { className?: string }) {
  return (
    <div className={cn("grid w-full place-items-center rounded-lg bg-subtle p-6 text-center", className)}>
      <div className="flex flex-col items-center gap-3 text-muted">
        <ImageIconPlaceholder />
        <p className="font-display text-nav uppercase">Your ad appears here</p>
      </div>
    </div>
  );
}

function ImageIconPlaceholder() {
  return (
    <span className="grid size-14 place-items-center rounded-sm bg-mint text-ink">
      <ImageIcon className="size-7" aria-hidden />
    </span>
  );
}
