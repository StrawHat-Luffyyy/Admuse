import { ArrowRight, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/cn";

type ActionCardProps = {
  href: string;
  icon: LucideIcon;
  title: string;
  description: string;
  /** Forces the hover look, for the States section of /design-system. */
  state?: "hover" | "focus";
  className?: string;
};

/** A card that leads somewhere: icon tile, title, one line, and an arrow. */
export function ActionCard({ href, icon: Icon, title, description, state, className }: ActionCardProps) {
  return (
    <Link
      href={href}
      className={cn(
        "group flex items-center gap-4 rounded-lg border-hairline border-line/60 bg-surface p-4 transition-[box-shadow,translate] duration-150 hover:-translate-y-0.5 hover:shadow-panel focus-visible:shadow-glow-teal focus-visible:outline-none",
        state === "hover" && "-translate-y-0.5 shadow-panel",
        state === "focus" && "focus-glow",
        className,
      )}
    >
      <span className="grid size-14 shrink-0 place-items-center rounded-sm bg-mint">
        <Icon className="size-7" aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-sans text-body-sm font-semibold">{title}</span>
        <span className="mt-1 block text-caption text-muted">{description}</span>
      </span>
      <span
        className={cn(
          "grid size-8 shrink-0 place-items-center rounded-full border-hairline border-ink transition-colors group-hover:bg-ink group-hover:text-cream",
          state === "hover" && "bg-ink text-cream",
        )}
      >
        <ArrowRight className="size-4" aria-hidden />
      </span>
    </Link>
  );
}
