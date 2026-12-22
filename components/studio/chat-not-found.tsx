import { History, type LucideIcon, Plus, SearchX } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { StudioPanel } from "@/components/studio/studio-panel";
import { buttonVariants } from "@/components/ui/button";

function NoChat({ icon: Icon, title, text, action }: { icon: LucideIcon; title: string; text: string; action: ReactNode }) {
  return (
    <StudioPanel aria-label={title} className="lg:col-span-2">
      <div className="m-auto flex max-w-sm flex-col items-center gap-4 py-16 text-center">
        <span className="grid size-14 place-items-center rounded-sm bg-mint">
          <Icon className="size-7" aria-hidden />
        </span>
        <h1 className="font-display text-h2">{title}</h1>
        <p className="text-body-sm text-muted">{text}</p>
        {action}
      </div>
    </StudioPanel>
  );
}

/**
 * What a chat that isn't in the open workspace shows. The page renders this instead
 * of calling notFound(), because Next keeps its not-found page until the path
 * changes, and coming back to a tab must be able to bring the chat back.
 */
export function ChatNotFound() {
  return (
    <NoChat
      icon={SearchX}
      title="This chat doesn't exist"
      text="It may belong to another team, so try switching in the account menu. Or it was deleted, or the link is wrong."
      action={
        <Link href="/studio" className={buttonVariants({ variant: "action" })}>
          <Plus aria-hidden />
          New chat
        </Link>
      }
    />
  );
}

/** A chat of the caller's that is older than their plan shows. */
export function ChatTooOld({ days, canUpgrade }: { days: number; canUpgrade: boolean }) {
  return (
    <NoChat
      icon={History}
      title="This chat is hidden"
      text={`This plan shows chats from the last ${days} days. Nothing was deleted${canUpgrade ? ", so a plan with full history brings it back" : ""}.`}
      action={
        <Link href={canUpgrade ? "/pricing" : "/studio"} className={buttonVariants({ variant: "action" })}>
          {canUpgrade ? "See plans" : "New chat"}
        </Link>
      }
    />
  );
}
