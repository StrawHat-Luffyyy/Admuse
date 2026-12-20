import type { LucideIcon } from "lucide-react";
import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/cn";

const LOOK =
  "flex h-8 items-center gap-4 rounded-full border-hairline border-ink px-5 font-sans text-body-sm font-medium text-ink transition-colors duration-150 hover:bg-subtle focus-visible:shadow-glow-teal focus-visible:outline-none";

type NavItemProps = {
  href: string;
  icon: LucideIcon;
  children: ReactNode;
  active?: boolean;
  /** Forces a look, for the States section of /design-system. */
  state?: "hover" | "focus";
  className?: string;
};

/** A row of the vertical menu. The current page is yellow. */
export function NavItem({ href, icon: Icon, active = false, state, className, children }: NavItemProps) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        LOOK,
        active && "border-yellow bg-yellow hover:bg-yellow",
        state === "hover" && !active && "bg-subtle",
        state === "focus" && "focus-glow",
        className,
      )}
    >
      <Icon className="size-5 shrink-0" aria-hidden />
      {children}
    </Link>
  );
}

/** The same row for something that happens here, such as opening a window. */
export function NavButton({ icon: Icon, className, children, ...props }: ComponentProps<"button"> & { icon: LucideIcon }) {
  return (
    <button type="button" className={cn(LOOK, "w-full disabled:opacity-40", className)} {...props}>
      <Icon className="size-5 shrink-0" aria-hidden />
      {children}
    </button>
  );
}
