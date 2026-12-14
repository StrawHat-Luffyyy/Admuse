import { Check } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/cn";

type CheckboxProps = Omit<ComponentProps<"input">, "type"> & { label: ReactNode };

/** A native checkbox, restyled. Works without JavaScript. */
export function Checkbox({ label, className, disabled, ...props }: CheckboxProps) {
  return (
    <label
      className={cn(
        "inline-flex cursor-pointer select-none items-center gap-3 font-sans text-body-sm text-ink",
        disabled && "cursor-not-allowed opacity-50",
      )}
    >
      <span className="relative grid size-6 place-items-center">
        <input
          type="checkbox"
          disabled={disabled}
          className={cn(
            "peer size-6 cursor-[inherit] appearance-none rounded-sm border-hairline border-ink/30 bg-surface transition-colors duration-150 checked:border-teal checked:bg-teal focus-visible:shadow-glow-teal focus-visible:outline-none",
            className,
          )}
          {...props}
        />
        <Check
          aria-hidden
          strokeWidth={3}
          className="pointer-events-none absolute size-4 text-cream opacity-0 peer-checked:opacity-100"
        />
      </span>
      {label}
    </label>
  );
}
