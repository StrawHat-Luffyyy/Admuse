import type { LucideIcon } from "lucide-react";
import { useId, type ComponentProps, type ReactNode } from "react";
import { cn } from "@/lib/cn";

export type InputProps = ComponentProps<"input"> & {
  icon?: LucideIcon;
  /** Shown under the field and announced with it. Also turns the border red. */
  error?: string;
  /** Content inside the right edge, such as the password eye button. */
  trailing?: ReactNode;
};

export function Input({ icon: Icon, error, trailing, className, id, ...props }: InputProps) {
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
            "h-10 w-full rounded-md border-hairline border-ink/20 bg-surface font-sans text-body-sm text-ink transition-[border-color,box-shadow] duration-150 placeholder:text-muted focus:border-teal focus:shadow-glow-teal focus:outline-none disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-danger",
            Icon ? "pl-12" : "pl-4",
            trailing ? "pr-12" : "pr-4",
            className,
          )}
          {...props}
        />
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
