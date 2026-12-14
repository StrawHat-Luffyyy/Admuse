import type { LucideIcon } from "lucide-react";
import { useId, type ComponentProps, type ReactNode } from "react";
import { cn } from "@/lib/cn";

export type InputProps = ComponentProps<"input"> & {
  icon?: LucideIcon;
  /** Shown under the field and announced with it. Also turns the border red. */
  error?: string;
  /** Content inside the right edge, such as the password eye button. */
  trailing?: ReactNode;
  /** Clickable content inside the left edge, such as an attach button. Use instead of icon. */
  leading?: ReactNode;
  /** "pill" is taller and fully rounded, as in the studio composer. */
  shape?: "default" | "pill";
};

export function Input({ icon: Icon, error, trailing, leading, shape = "default", className, id, ...props }: InputProps) {
  const autoId = useId();
  const errorId = `${id ?? autoId}-error`;

  return (
    <div className="w-full">
      <div className="relative">
        {Icon && (
          <Icon
            aria-hidden
            className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-ink"
          />
        )}
        <input
          id={id}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          className={cn(
            "w-full border-hairline border-ink/20 bg-surface font-sans text-body-sm text-ink transition-[border-color,box-shadow] duration-150 placeholder:text-muted focus:border-teal focus:shadow-glow-teal focus:outline-none disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-danger",
            shape === "pill" ? "h-12 rounded-full" : "h-10 rounded-md",
            Icon || leading ? (shape === "pill" ? "pl-14" : "pl-12") : shape === "pill" ? "pl-6" : "pl-4",
            trailing ? (shape === "pill" ? "pr-14" : "pr-12") : shape === "pill" ? "pr-6" : "pr-4",
            className,
          )}
          {...props}
        />
        {leading && <div className="absolute top-1/2 left-2 -translate-y-1/2">{leading}</div>}
        {trailing && <div className="absolute top-1/2 right-2 -translate-y-1/2">{trailing}</div>}
      </div>
      {error && (
        <p id={errorId} className="mt-1.5 text-caption text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
