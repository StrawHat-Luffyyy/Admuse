import type { LucideIcon } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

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
        "flex h-8 items-center gap-4 rounded-full border-hairline border-ink px-5 font-sans text-body-sm font-medium text-ink transition-colors duration-150 hover:bg-subtle focus-visible:shadow-glow-teal focus-visible:outline-none",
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
