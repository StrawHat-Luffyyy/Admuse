import { useId } from "react";
import { cn } from "@/lib/cn";

type LogoProps = {
  /** Hide the "AdMuse" wordmark and show the mark only. */
  markOnly?: boolean;
  className?: string;
};

/** The AdMuse mark (three slanted teal strokes) and wordmark. */
export function Logo({ markOnly = false, className }: LogoProps) {
  const gradientId = useId();

  return (
    <span className={cn("inline-flex items-center gap-2 text-ink sm:gap-4", className)}>
      <svg viewBox="0 0 66 32" className="h-6 w-auto shrink-0 sm:h-8" aria-hidden={!markOnly} role={markOnly ? "img" : undefined} aria-label={markOnly ? "AdMuse" : undefined}>
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="var(--color-mint)" />
            <stop offset="0.55" stopColor="var(--color-teal)" />
          </linearGradient>
        </defs>
        <rect x="6" y="1" width="15" height="30" rx="7.5" transform="skewX(-18)" fill={`url(#${gradientId})`} />
        <rect x="27" y="1" width="15" height="30" rx="7.5" transform="skewX(-18)" fill="var(--color-teal)" />
        <rect x="48" y="1" width="15" height="30" rx="7.5" transform="skewX(-18)" fill="var(--color-teal)" />
      </svg>
      {!markOnly && <span className="font-display text-section font-bold tracking-tight sm:text-h2">AdMuse</span>}
    </span>
  );
}
