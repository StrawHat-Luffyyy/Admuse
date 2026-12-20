import { Plus, SearchX } from "lucide-react";
import Link from "next/link";
import { StudioPanel } from "@/components/studio/studio-panel";
import { buttonVariants } from "@/components/ui/button";

/**
 * What a chat that isn't in the open workspace shows. The page renders this instead
 * of calling notFound(), because Next keeps its not-found page until the path
 * changes, and coming back to a tab must be able to bring the chat back.
 */
export function ChatNotFound() {
  return (
    <StudioPanel aria-label="Chat not found" className="lg:col-span-2">
      <div className="m-auto flex max-w-sm flex-col items-center gap-4 py-16 text-center">
        <span className="grid size-14 place-items-center rounded-sm bg-mint">
          <SearchX className="size-7" aria-hidden />
        </span>
        <h1 className="font-display text-h2">This chat doesn&apos;t exist</h1>
        <p className="text-body-sm text-muted">It may belong to another team, so try switching in the account menu. Or it was deleted, or the link is wrong.</p>
        <Link href="/studio" className={buttonVariants({ variant: "action" })}>
          <Plus aria-hidden />
          New chat
        </Link>
      </div>
    </StudioPanel>
  );
}
