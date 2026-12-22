import { Bell, Box, Tag, type LucideIcon } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { CreditsPill } from "@/components/credits-pill";
import { Logo } from "@/components/logo";
import { buttonVariants } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { cn } from "@/lib/cn";

type Section = "studio" | "pricing";

const LINKS: { section: Section; href: string; label: string; icon: LucideIcon }[] = [
  { section: "studio", href: "/studio", label: "Studio", icon: Box },
  { section: "pricing", href: "/pricing", label: "Pricing", icon: Tag },
];

type AppHeaderProps = {
  active?: Section;
  /** Left out when signed out. */
  credits?: number;
  /** The account menu. Left out when signed out. */
  account?: ReactNode;
  /** On the landing page, a sign in link instead of the bell, because a visitor has no notifications. */
  visitor?: boolean;
  className?: string;
};

/**
 * The app header. Signed out it shows only the links and the bell. On phones
 * the Studio and Pricing links move to a second row and the bell is hidden.
 */
export function AppHeader({ active, credits, account, visitor = false, className }: AppHeaderProps) {
  return (
    <header
      className={cn(
        "flex flex-wrap items-center gap-x-4 gap-y-3 rounded-xl border-hairline border-line/60 bg-surface/70 px-4 py-3 md:h-19 md:flex-nowrap md:px-8 md:py-0",
        className,
      )}
    >
      <Link href="/" className="rounded-full focus-visible:shadow-glow-teal focus-visible:outline-none">
        <Logo />
      </Link>

      <nav aria-label="Main" className="order-last flex w-full gap-2 md:order-none md:mx-auto md:w-auto md:gap-4">
        {LINKS.map(({ section, href, label, icon: Icon }) => {
          const current = section === active;
          return (
            <Link
              key={section}
              href={href}
              aria-current={current ? "page" : undefined}
              className={cn(
                "flex h-11 flex-1 items-center justify-center gap-3 rounded-full px-4 sm:px-8 font-display text-nav uppercase transition-colors duration-150 hover:bg-subtle focus-visible:shadow-glow-teal focus-visible:outline-none md:flex-none",
                current && "bg-ink text-cream hover:bg-line",
              )}
            >
              <Icon className="size-6" aria-hidden />
              {label}
            </Link>
          );
        })}
      </nav>

      <div className="ml-auto flex items-center gap-2 sm:gap-3 md:ml-0 md:gap-5">
        {credits !== undefined && (
          <CreditsPill credits={credits} className="max-sm:h-9 max-sm:px-3 max-sm:text-label" />
        )}
        {visitor ? (
          <Link href="/sign-in" className={cn(buttonVariants({ variant: "secondary" }), "h-11")}>
            Sign in
          </Link>
        ) : (
          <IconButton icon={Bell} label="Notifications" shape="round" className="max-sm:hidden" />
        )}
        {account}
      </div>
    </header>
  );
}
