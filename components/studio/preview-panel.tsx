"use client";

import { Crop, Download, Image as ImageIcon, LoaderCircle, Pencil, Type } from "lucide-react";
import { useState } from "react";
import { AspectToggle } from "@/components/ui/aspect-toggle";
import { Barcode } from "@/components/ui/barcode";
import { Button, buttonVariants } from "@/components/ui/button";
import { ExtendFrame } from "@/components/studio/extend-frame";
import { HeadlineForm } from "@/components/studio/headline-form";
import { ImageTile } from "@/components/ui/image-tile";
import { VariationTile } from "@/components/studio/variation-tile";
import { PREVIEW_ACTIONS } from "@/components/studio/modes";
import { UpscaleRow } from "@/components/studio/upscale-row";
import { VersionStrip } from "@/components/studio/version-strip";
import type { ActionState } from "@/lib/action-state";
import { type FillRatio, isFillRatio } from "@/lib/aspect";
import { cn } from "@/lib/cn";
import type { AspectRatio, ImageRef, Variation } from "@/lib/data/types";

// On desktop a tall picture also shrinks to what the controls (--controls) and the row
// about AI under the picture (--row) leave of the window, so the headline at its top stays in view while it is being typed.
const ASPECT_CLASS: Record<AspectRatio, string> = {
  "1:1": "aspect-square lg:max-w-[max(16rem,calc(100dvh-var(--controls)-var(--row)))]",
  "4:5": "aspect-[4/5] lg:max-w-[max(16rem,calc((100dvh-var(--controls)-var(--row))*0.8))]",
  "16:9": "aspect-video",
  // On phones it is narrower than the screen, so Download stays close.
  "9:16": "aspect-[9/16] max-w-64 lg:max-w-[max(12rem,calc((100dvh-var(--controls)-var(--row))*0.5625))]",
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
  /** Makes the 16:9 or 9:16 version of the ad shown large. */
  onExtend?: (ratio: FillRatio) => Promise<ActionState>;
  /** Upscales the picture shown large. Left out when the plan doesn't include it. */
  onUpscale?: () => Promise<ActionState>;
  /** Whether the reader may buy a plan that does. */
  canUpgrade?: boolean;
  /** Saves the headline of the ad shown large. */
  onHeadline?: (text: string) => Promise<ActionState>;
  ratio: AspectRatio;
  onRatioChange: (ratio: AspectRatio) => void;
  resizeOpen: boolean;
  onResizeToggle: () => void;
};

/** The selected ad, large, with its headline, sizes and download. */
export function PreviewPanel({
  current,
  siblings,
  versions,
  selectedId,
  onSelect,
  onRetry,
  onEdit,
  onExtend,
  onUpscale,
  canUpgrade,
  onHeadline,
  ratio,
  onRatioChange,
  resizeOpen,
  onResizeToggle,
}: PreviewPanelProps) {
  const ready = current?.status === "succeeded";
  const [headlineOpen, setHeadlineOpen] = useState(false);
  const view = ready ? current.sizes?.[ratio] : undefined;
  // Without the plan for it, and with no plan to buy, there is nothing to offer.
  const upscale = view?.status === "ready" && (onUpscale || canUpgrade) ? view.upscale : undefined;

  return (
    <div
      className={cn(
        "flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto",
        headlineOpen && resizeOpen ? "[--controls:36rem]" : headlineOpen || resizeOpen ? "[--controls:32.5rem]" : "[--controls:28rem]",
        upscale || (view && view.status !== "ready") ? "[--row:4.25rem]" : "[--row:0rem]",
      )}
    >
      <div className="flex items-start gap-3">
        <div className="flex min-h-0 min-w-0 flex-1 justify-center">
          {view?.status === "ready" ? (
            <AdImage image={view.image} className={ASPECT_CLASS[ratio]} />
          ) : view && current?.image && isFillRatio(ratio) ? (
            // The key has the size too, so an error from one size doesn't show on the other.
            <ExtendFrame
              key={`${current.id}:${ratio}`}
              ratio={ratio}
              image={current.image}
              className={ASPECT_CLASS[ratio]}
              view={view}
              onExtend={onExtend && (() => onExtend(ratio))}
            />
          ) : current ? (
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

      {headlineOpen && ready && onHeadline && (
        <HeadlineForm key={`${current.id}:${current.headline ?? ""}`} saved={current.headline ?? ""} onSave={onHeadline} />
      )}

      {resizeOpen && (
        <AspectToggle value={ratio} onChange={onRatioChange} label="Ad size" disabled={!ready} className="shrink-0 pr-7 max-sm:pr-0" />
      )}

      {upscale && <UpscaleRow key={`${current?.id}:${ratio}`} view={upscale} onUpscale={onUpscale} canUpgrade={canUpgrade} />}

      <div className={PREVIEW_ACTIONS}>
        <Button variant="secondary" icon={Pencil} onClick={onEdit} disabled={!ready || !onEdit}>
          Edit
        </Button>
        <Button
          variant="secondary"
          icon={Type}
          onClick={() => setHeadlineOpen((open) => !open)}
          aria-pressed={headlineOpen}
          disabled={!ready || !onHeadline}
          className={cn(headlineOpen && "bg-subtle")}
        >
          Headline
        </Button>
        <Button variant="secondary" icon={Crop} onClick={onResizeToggle} aria-pressed={resizeOpen} disabled={!ready} className={cn(resizeOpen && "bg-subtle")}>
          Resize
        </Button>
        {view?.status === "ready" ? (
          <a href={view.download} download={view.fileName} className={cn(buttonVariants({ variant: "action" }), "col-span-3")}>
            <Download aria-hidden />
            Download
          </a>
        ) : (
          <Button variant="action" icon={Download} disabled className="col-span-3">
            Download
          </Button>
        )}
      </div>
    </div>
  );
}

/** A new size or headline is drawn on its first view, which takes a moment, so the last picture stays until then. */
function AdImage({ image, className }: { image: ImageRef; className: string }) {
  const [done, setDone] = useState<{ src: string; ok: boolean }>();
  const finished = done?.src === image.src;
  return (
    <div className={cn("relative w-full overflow-hidden rounded-lg", className)} aria-busy={!finished}>
      <ImageTile
        src={image.src}
        alt={image.alt}
        sizes="(min-width: 1024px) 440px, 100vw"
        priority
        onLoad={() => setDone({ src: image.src, ok: true })}
        onError={() => setDone({ src: image.src, ok: false })}
        className="absolute inset-0 rounded-lg"
      />
      {!finished && (
        <span className="absolute right-3 bottom-3 grid size-9 place-items-center rounded-full bg-surface">
          <LoaderCircle className="size-5 animate-spin motion-reduce:animate-none" aria-hidden />
        </span>
      )}
      {finished && !done.ok && (
        <p role="alert" className="absolute inset-0 grid place-items-center bg-subtle p-6 text-center text-body-sm text-muted">
          This picture couldn&apos;t be loaded. Reload the page, or try a different headline.
        </p>
      )}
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
