import { cva, type VariantProps } from "class-variance-authority";
import type { LucideIcon } from "lucide-react";
import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

export const iconButtonVariants = cva(
  "inline-grid shrink-0 place-items-center border-hairline border-line/70 bg-surface text-ink transition-[background-color,box-shadow,translate] duration-150 hover:bg-subtle focus-visible:shadow-glow-teal focus-visible:outline-none active:translate-y-px disabled:pointer-events-none disabled:opacity-40 aria-pressed:[&_svg]:fill-current",
  {
    variants: {
      shape: {
        round: "size-13 rounded-full [&_svg]:size-6",
        square: "size-11 rounded-md [&_svg]:size-5.5",
      },
      // Forces a look for the States section of /design-system. Leave unset in the app.
      state: { hover: "bg-subtle", focus: "focus-glow", active: "translate-y-px" },
    },
    defaultVariants: { shape: "square" },
  },
);

type IconButtonProps = Omit<ComponentProps<"button">, "children"> &
  VariantProps<typeof iconButtonVariants> & {
    icon: LucideIcon;
    /** Required: the button has no visible text. */
    label: string;
  };

export function IconButton({ icon: Icon, label, shape, state, className, type = "button", ...props }: IconButtonProps) {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={cn(iconButtonVariants({ shape, state }), className)}
      {...props}
    >
      <Icon aria-hidden />
    </button>
  );
}
