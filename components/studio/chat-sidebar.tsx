import { Plus, User } from "lucide-react";
import Link from "next/link";
import { AccountButton } from "@/components/account-button";
import { ChatList, type RemoveChat } from "@/components/studio/chat-list";
import { Barcode } from "@/components/ui/barcode";
import { buttonVariants } from "@/components/ui/button";
import { Divider } from "@/components/ui/divider";
import { cn } from "@/lib/cn";
import type { ListedChat } from "@/lib/data/types";

type ChatSidebarProps = {
  chats: ListedChat[];
  /** Older chats the plan doesn't show. */
  hidden: number;
  /** Whether a plan that shows them can be bought. */
  canUpgrade: boolean;
  remove: RemoveChat;
  onNavigate?: () => void;
};

/** New chat, then the recent chats. Used in the desktop column and the phone drawer. */
export function ChatSidebar({ chats, hidden, canUpgrade, remove, onNavigate }: ChatSidebarProps) {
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
        <ChatList chats={chats} remove={remove} onNavigate={onNavigate} />
        <Divider />
        {hidden > 0 && (
          <p className="px-2 py-4 text-caption text-muted">
            {hidden === 1 ? "1 older chat is" : `${hidden} older chats are`} hidden on this plan.{" "}
            {canUpgrade && (
              <Link href="/pricing" onClick={onNavigate} className="text-ink underline underline-offset-4">
                See plans
              </Link>
            )}
          </p>
        )}
      </nav>
      <Barcode className="mt-4 h-6 w-32 shrink-0" />
      <Divider className="mt-3" />
      <Link
        href="/profile"
        onClick={onNavigate}
        className="mt-2 flex h-11 shrink-0 items-center gap-3 rounded-full px-3 text-body-sm font-medium transition-colors duration-150 hover:bg-subtle focus-visible:shadow-glow-teal focus-visible:outline-none"
      >
        <User className="size-5" aria-hidden />
        Profile
      </Link>
      <AccountButton variant="row" className="shrink-0" />
    </div>
  );
}
