import { Zap } from "lucide-react";
import { cn } from "@/lib/cn";

type CreditsPillProps = {
  /** Generations left this month. Comes from entitlements, never hard coded in the app. */
  credits: number;
  className?: string;
};

export function CreditsPill({ credits, className }: CreditsPillProps) {
  return (
    <span
      className={cn(
        "inline-flex h-10 items-center gap-2 whitespace-nowrap rounded-full bg-mint px-4 font-display text-nav text-ink uppercase",
        className,
      )}
    >
      <Zap className="size-5 fill-teal text-teal" aria-hidden />
      {credits}
      <span className="max-sm:sr-only">{credits === 1 ? "credit" : "credits"}</span>
    </span>
  );
}
