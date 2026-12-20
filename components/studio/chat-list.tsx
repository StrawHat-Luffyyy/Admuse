"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { LocalTime } from "@/components/studio/local-time";
import { ImageTile } from "@/components/ui/image-tile";
import { cn } from "@/lib/cn";
import type { ChatSummary } from "@/lib/data/types";

type ChatListProps = {
  chats: ChatSummary[];
  /** Called when a row is clicked, so a drawer can close. */
  onNavigate?: () => void;
};

/** The recent chats. The open one is mint. */
export function ChatList({ chats, onNavigate }: ChatListProps) {
  const { chatId } = useParams<{ chatId?: string }>();

  if (chats.length === 0) {
    return <p className="px-2 py-4 text-body-sm text-muted">No recent chats. Start one with New chat.</p>;
  }

  return (
    <ul className="divide-y divide-ink/15">
      {chats.map((chat) => {
        const current = chat.id === chatId;
        return (
          <li key={chat.id} className="py-1.5">
            <Link
              href={`/studio/${chat.id}`}
              onClick={onNavigate}
              aria-current={current ? "page" : undefined}
              className={cn(
                "flex items-center gap-4 rounded-md p-2 transition-colors duration-150 hover:bg-subtle focus-visible:shadow-glow-teal focus-visible:outline-none",
                current && "bg-mint hover:bg-mint",
              )}
            >
              <ImageTile src={chat.thumbnail.src} alt="" sizes="64px" className="size-16 shrink-0" />
              <span className="min-w-0">
                <span className="block truncate font-display text-body text-ink">{chat.title}</span>
                <LocalTime iso={chat.updatedAt} className="block font-display text-caption text-muted" />
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
