import { cva, type VariantProps } from "class-variance-authority";
import type { LucideIcon } from "lucide-react";
import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

export const pillVariants = cva(
  "inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-full px-4 font-display text-label uppercase [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      tone: {
        mint: "bg-mint text-ink", // Pro
        subtle: "bg-subtle text-ink", // Free
        outline: "border-hairline border-ink text-ink", // New
        soft: "border-hairline border-ink/15 bg-surface text-ink", // AI enhanced, Generated
      },
      size: { md: "h-8 px-4", sm: "h-7 px-3 text-caption" },
    },
    defaultVariants: { tone: "soft", size: "md" },
  },
);

type PillProps = ComponentProps<"span"> &
  VariantProps<typeof pillVariants> & {
    icon?: LucideIcon;
    /** A small teal dot before the label, as on "AI enhanced". */
    dot?: boolean;
  };

export function Pill({ tone, size, icon: Icon, dot, className, children, ...props }: PillProps) {
  return (
    <span className={cn(pillVariants({ tone, size }), className)} {...props}>
      {dot && <span className="size-2.5 rounded-full bg-teal" aria-hidden />}
      {Icon && <Icon aria-hidden />}
      {children}
    </span>
  );
}
