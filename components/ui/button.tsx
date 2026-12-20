import { cva, type VariantProps } from "class-variance-authority";
import { LoaderCircle, type LucideIcon } from "lucide-react";
import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

export const buttonVariants = cva(
  "inline-flex h-10 select-none items-center justify-center gap-2.5 rounded-full px-6 font-display text-label uppercase transition-[background-color,box-shadow,translate] duration-150 focus-visible:shadow-glow-teal focus-visible:outline-none active:translate-y-px disabled:pointer-events-none disabled:opacity-40 [&_svg]:size-4.5 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        primary: "bg-ink text-cream hover:bg-line",
        action: "bg-yellow text-ink hover:shadow-glow-yellow",
        secondary: "border-hairline border-ink text-ink hover:bg-subtle",
        ghost: "bg-mint text-ink hover:bg-teal",
        danger: "bg-danger text-cream hover:bg-ink",
      },
      // Forces a look for the States section of /design-system. Leave unset in the app.
      state: { hover: "", focus: "focus-glow", active: "translate-y-px" },
    },
    compoundVariants: [
      { variant: "primary", state: "hover", className: "bg-line" },
      { variant: "action", state: "hover", className: "shadow-glow-yellow" },
      { variant: "secondary", state: "hover", className: "bg-subtle" },
      { variant: "ghost", state: "hover", className: "bg-teal" },
      { variant: "danger", state: "hover", className: "bg-ink" },
    ],
    defaultVariants: { variant: "primary" },
  },
);

type ButtonProps = ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    icon?: LucideIcon;
    loading?: boolean;
  };

export function Button({
  variant,
  state,
  icon: Icon,
  loading = false,
  disabled,
  className,
  children,
  type = "button",
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn(buttonVariants({ variant, state }), className)}
      {...props}
    >
      {loading ? (
        <LoaderCircle className="animate-spin" aria-hidden />
      ) : (
        Icon && <Icon aria-hidden />
      )}
      {children}
    </button>
  );
}
