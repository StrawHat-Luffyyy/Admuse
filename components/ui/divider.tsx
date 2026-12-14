import { cn } from "@/lib/cn";

type DividerProps = {
  orientation?: "horizontal" | "vertical";
  className?: string;
};

export function Divider({ orientation = "horizontal", className }: DividerProps) {
  return (
    <div
      role="separator"
      aria-orientation={orientation}
      className={cn("shrink-0 bg-ink/15", orientation === "horizontal" ? "h-px w-full" : "w-px self-stretch", className)}
    />
  );
}
