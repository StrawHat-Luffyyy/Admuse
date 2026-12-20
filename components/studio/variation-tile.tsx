import { Clock, LoaderCircle, RotateCcw, TriangleAlert } from "lucide-react";
import { ImageTile } from "@/components/ui/image-tile";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/cn";
import type { Variation } from "@/lib/data/types";

type VariationTileProps = {
  variation: Variation;
  /** 1-based position, for the accessible name. */
  index: number;
  /** Replaces "Variation 2" in the accessible name. */
  name?: string;
  selected?: boolean;
  /** Makes a finished tile a button. */
  onSelect?: () => void;
  /** Shows "Try again" on a failed tile. */
  onRetry?: () => void;
  size?: "sm" | "lg";
  sizes?: string;
  className?: string;
};

const LABEL = { queued: "Waiting", running: "Generating", succeeded: "Done", failed: "Failed" } as const;

/**
 * One ad in one of its four states. Give it a size or aspect with className;
 * the content fills it.
 */
export function VariationTile({
  variation,
  index,
  name: ownName,
  selected = false,
  onSelect,
  onRetry,
  size = "sm",
  sizes = "160px",
  className,
}: VariationTileProps) {
  const name = `${ownName ?? `Variation ${index}`}, ${LABEL[variation.status]}`;
  const frame = cn(
    "relative overflow-hidden rounded-md border-2 border-transparent",
    selected && "border-teal",
    className,
  );
  const big = size === "lg";

  if (variation.status === "succeeded" && variation.image) {
    const image = (
      <ImageTile
        src={variation.image.src}
        alt={variation.image.alt}
        sizes={sizes}
        priority={big}
        className={cn("absolute inset-0", big ? "rounded-lg" : "rounded-sm")}
      />
    );
    if (!onSelect) return <div className={cn(frame, big && "rounded-lg border-0")}>{image}</div>;
    return (
      <button
        type="button"
        onClick={onSelect}
        aria-label={name}
        aria-pressed={selected}
        className={cn(frame, "p-1 transition-[translate,box-shadow] duration-150 hover:-translate-y-0.5 focus-visible:shadow-glow-teal focus-visible:outline-none")}
      >
        <span className="absolute inset-1 overflow-hidden rounded-sm">{image}</span>
      </button>
    );
  }

  return (
    <div
      role="status"
      aria-label={name}
      className={cn(frame, "grid place-items-center border-line/15 bg-subtle p-2 text-center", big && "rounded-lg")}
    >
      {variation.status === "running" && <Skeleton className="absolute inset-0 rounded-none" />}
      <div className={cn("relative flex flex-col items-center", big ? "gap-3" : "gap-1.5")}>
        {variation.status === "queued" && <Clock className={big ? "size-10" : "size-6"} aria-hidden />}
        {variation.status === "running" && (
          <LoaderCircle className={cn("animate-spin motion-reduce:animate-none", big ? "size-10" : "size-6")} aria-hidden />
        )}
        {variation.status === "failed" && <TriangleAlert className={cn("text-danger", big ? "size-10" : "size-6")} aria-hidden />}
        <span className={cn("font-display uppercase", big ? "text-nav" : "text-label")}>{LABEL[variation.status]}</span>
        {variation.status === "running" && big && <span className="text-body-sm text-muted">Usually about 20 seconds.</span>}
        {variation.status === "failed" && (
          <>
            {big && variation.error && <span className="text-caption text-muted">{variation.error}</span>}
            {onRetry && (
              <button
                type="button"
                onClick={onRetry}
                className="mt-1 inline-flex h-7 items-center whitespace-nowrap gap-1.5 rounded-full border-hairline border-ink px-3 font-display text-caption uppercase transition-colors hover:bg-surface focus-visible:shadow-glow-teal focus-visible:outline-none"
              >
                <RotateCcw className="size-3.5" aria-hidden />
                Try again
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
}
