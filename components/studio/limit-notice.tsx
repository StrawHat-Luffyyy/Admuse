import { Zap } from "lucide-react";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/cn";

type LimitNoticeProps = {
  /** Why nothing can be made, in one or two short sentences. */
  text: string;
  /** Shows the way to the plans. Leave it out when the reader can't buy a bigger one. */
  canUpgrade: boolean;
  className?: string;
};

/** Takes the prompt field's place when the open workspace can't make anything. */
export function LimitNotice({ text, canUpgrade, className }: LimitNoticeProps) {
  return (
    <div role="status" className={cn("flex flex-wrap items-center gap-4 rounded-lg bg-mint p-4 sm:p-5", className)}>
      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-surface">
        <Zap className="size-5 fill-teal text-teal" aria-hidden />
      </span>
      <p className="min-w-44 flex-1">{text}</p>
      {canUpgrade && (
        <Link href="/pricing" className={cn(buttonVariants({ variant: "action" }), "max-sm:w-full")}>
          Upgrade
        </Link>
      )}
    </div>
  );
}
