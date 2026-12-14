import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

const CORNERS = [
  "top-0 left-0 border-t-2 border-l-2 rounded-tl-md",
  "top-0 right-0 border-t-2 border-r-2 rounded-tr-md",
  "bottom-0 left-0 border-b-2 border-l-2 rounded-bl-md",
  "bottom-0 right-0 border-b-2 border-r-2 rounded-br-md",
];

type CornerFrameProps = ComponentProps<"div"> & {
  /** Size of each bracket arm. */
  arm?: "sm" | "md";
};

/** Four corner brackets around its children, like a camera viewfinder. */
export function CornerFrame({ arm = "md", className, children, ...props }: CornerFrameProps) {
  return (
    <div className={cn("relative", className)} {...props}>
      {CORNERS.map((corner) => (
        <span
          key={corner}
          aria-hidden
          className={cn("pointer-events-none absolute border-ink", arm === "md" ? "size-7" : "size-5", corner)}
        />
      ))}
      {children}
    </div>
  );
}
