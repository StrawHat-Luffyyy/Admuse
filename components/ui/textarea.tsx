import { useId, type ComponentProps, type ReactNode } from "react";
import { cn } from "@/lib/cn";

type TextareaProps = Omit<ComponentProps<"textarea">, "rows"> & {
  /** Shown under the field and announced with it. Also turns the border red. */
  error?: string;
  /** Clickable content inside the left edge, such as an attach button. */
  leading?: ReactNode;
  /** Clickable content inside the right edge, such as a send button. */
  trailing?: ReactNode;
};

/**
 * A text field that looks like a pill at one line, grows with its text to four lines and
 * then scrolls. A browser without field-sizing keeps one line that scrolls.
 */
export function Textarea({ error, leading, trailing, className, id, ...props }: TextareaProps) {
  const autoId = useId();
  const errorId = `${id ?? autoId}-error`;

  return (
    <div className="w-full">
      <div className="relative">
        <textarea
          id={id}
          rows={1}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          className={cn(
            "block max-h-30 min-h-12 w-full resize-none rounded-xl border-hairline border-ink/20 bg-surface py-[calc(0.75rem-var(--border-hairline))] font-sans text-body text-ink transition-[border-color,box-shadow] duration-150 [field-sizing:content] [scrollbar-width:thin] placeholder:text-muted focus:border-teal focus:shadow-glow-teal focus:outline-none disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-danger",
            leading ? "pl-14" : "pl-6",
            trailing ? "pr-14" : "pr-6",
            className,
          )}
          {...props}
        />
        {leading && <div className="absolute bottom-1.5 left-2">{leading}</div>}
        {trailing && <div className="absolute right-2 bottom-1.5">{trailing}</div>}
      </div>
      {error && (
        <p id={errorId} className="mt-1.5 text-caption text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
