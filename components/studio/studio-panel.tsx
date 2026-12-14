import type { ComponentProps } from "react";
import { CornerFrame } from "@/components/ui/corner-frame";
import { cn } from "@/lib/cn";

type StudioPanelProps = ComponentProps<"section"> & {
  /** Below lg, drop the frame and let the content use the whole width (the phone's main view). */
  flushBelowLg?: boolean;
};

/** One of the studio's three framed columns. Children scroll inside on desktop. */
export function StudioPanel({ flushBelowLg = false, className, children, ...props }: StudioPanelProps) {
  return (
    <section
      className={cn(
        "flex min-h-0 flex-col rounded-xl border-hairline border-line/60 bg-surface/60 p-3",
        flushBelowLg && "max-lg:border-0 max-lg:bg-transparent max-lg:p-0",
        className,
      )}
      {...props}
    >
      <CornerFrame
        arm="sm"
        className={cn("flex min-h-0 flex-1 flex-col p-3 sm:p-4", flushBelowLg && "max-lg:p-0 max-lg:[&>span]:hidden")}
      >
        {children}
      </CornerFrame>
    </section>
  );
}
