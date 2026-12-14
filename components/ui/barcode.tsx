import { cn } from "@/lib/cn";

// A fixed pattern of bar widths (1 = thin, 2 = thick, 0 = gap), so every render matches.
const PATTERN = [2, 1, 0, 1, 2, 0, 1, 1, 0, 2, 0, 1, 2, 1, 0, 1, 0, 2, 2, 0, 1, 0, 1, 2, 0, 1, 1, 0, 2, 1, 0, 1, 2, 0, 1];

type BarcodeProps = {
  orientation?: "horizontal" | "vertical";
  className?: string;
};

/** A decorative barcode. Hidden from screen readers. */
export function Barcode({ orientation = "horizontal", className }: BarcodeProps) {
  const vertical = orientation === "vertical";
  return (
    <div
      aria-hidden
      className={cn("flex justify-between", vertical ? "h-44 w-8 flex-col" : "h-9 w-36 flex-row", className)}
    >
      {PATTERN.map((width, i) => (
        <span
          key={i}
          className={cn(
            "shrink-0",
            width === 0 ? "bg-transparent" : "bg-ink/80",
            vertical ? (width === 2 ? "h-0.5" : "h-px") : width === 2 ? "w-0.5" : "w-px",
            vertical ? "w-full" : "h-full",
          )}
        />
      ))}
    </div>
  );
}
