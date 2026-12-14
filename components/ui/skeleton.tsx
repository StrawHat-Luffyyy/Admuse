import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

/** A placeholder block with a moving highlight, for content that is on its way. */
export function Skeleton({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      aria-hidden
      className={cn("bg-shimmer animate-shimmer rounded-md motion-reduce:animate-none", className)}
      {...props}
    />
  );
}
