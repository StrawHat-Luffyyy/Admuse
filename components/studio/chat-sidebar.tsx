import { Plus } from "lucide-react";
import Link from "next/link";
import { AccountButton } from "@/components/account-button";
import { ChatList } from "@/components/studio/chat-list";
import { Barcode } from "@/components/ui/barcode";
import { buttonVariants } from "@/components/ui/button";
import { Divider } from "@/components/ui/divider";
import { cn } from "@/lib/cn";
import type { ChatSummary } from "@/lib/data/types";

type ChatSidebarProps = {
  chats: ChatSummary[];
  /** Older chats the plan doesn't show. */
  hidden: number;
  onNavigate?: () => void;
};

/** New chat, then the recent chats. Used in the desktop column and the phone drawer. */
export function ChatSidebar({ chats, hidden, onNavigate }: ChatSidebarProps) {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <Link
        href="/studio"
        onClick={onNavigate}
        className={cn(buttonVariants({ variant: "ghost" }), "h-12 w-full justify-start border-hairline border-line/70 text-nav")}
      >
        <Plus aria-hidden />
        New chat
      </Link>
      <h2 className="mt-8 mb-3 px-1 font-display text-nav text-muted uppercase">Recent</h2>
      <Divider />
      <nav aria-label="Recent chats" className="-mx-1 mt-1 min-h-0 flex-1 overflow-y-auto px-1">
        <ChatList chats={chats} onNavigate={onNavigate} />
        <Divider />
        {hidden > 0 && (
          <p className="px-2 py-4 text-caption text-muted">
            {hidden === 1 ? "1 older chat is" : `${hidden} older chats are`} hidden on this plan.{" "}
            <Link href="/pricing" onClick={onNavigate} className="text-ink underline underline-offset-4">
              See plans
            </Link>
          </p>
        )}
      </nav>
      <Barcode className="mt-4 h-6 w-32 shrink-0" />
      <Divider className="mt-3" />
      <AccountButton variant="row" className="mt-2 shrink-0" />
    </div>
  );
}
