"use client";

import { Trash2 } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { DeleteChatDialog } from "@/components/studio/delete-chat-dialog";
import { LocalTime } from "@/components/studio/local-time";
import { ImageTile } from "@/components/ui/image-tile";
import type { ActionState } from "@/lib/action-state";
import { cn } from "@/lib/cn";
import type { ListedChat } from "@/lib/data/types";

/** isOpen: the chat is the one on screen. */
export type RemoveChat = (chatId: string, isOpen: boolean) => Promise<ActionState>;

type ChatListProps = {
  chats: ListedChat[];
  remove: RemoveChat;
  /** Called when a row is clicked, so a drawer can close. */
  onNavigate?: () => void;
};

/** The recent chats. The open one is mint. */
export function ChatList({ chats, remove, onNavigate }: ChatListProps) {
  const [deleting, setDeleting] = useState<ListedChat | null>(null);
  const { chatId } = useParams<{ chatId?: string }>();

  if (chats.length === 0) {
    return <p className="px-2 py-4 text-body-sm text-muted">No recent chats. Start one with New chat.</p>;
  }

  return (
    <>
    <ul className="divide-y divide-ink/15">
      {chats.map((chat) => {
        const current = chat.id === chatId;
        return (
          <li key={chat.id} className="group relative py-1.5">
            <Link
              href={`/studio/${chat.id}`}
              onClick={onNavigate}
              aria-current={current ? "page" : undefined}
              className={cn(
                "flex items-center gap-4 rounded-md p-2 transition-colors duration-150 hover:bg-subtle focus-visible:shadow-glow-teal focus-visible:outline-none",
                current && "bg-mint hover:bg-mint",
                chat.canDelete && "pr-12 pointer-fine:pr-2 pointer-fine:group-focus-within:pr-12 pointer-fine:group-hover:pr-12",
              )}
            >
              <ImageTile src={chat.thumbnail.src} alt="" sizes="64px" className="size-16 shrink-0" />
              <span className="min-w-0">
                <span className="block truncate font-display text-body text-ink">{chat.title}</span>
                <LocalTime iso={chat.updatedAt} className="block font-display text-caption text-muted" />
              </span>
            </Link>
            {chat.canDelete && (
              <button
                type="button"
                aria-label={`Delete ${chat.title}`}
                title="Delete chat"
                onClick={() => setDeleting(chat)}
                className="absolute top-1/2 right-1 grid size-11 -translate-y-1/2 place-items-center rounded-full text-muted transition-opacity duration-150 hover:text-danger focus-visible:opacity-100 focus-visible:shadow-glow-teal focus-visible:outline-none pointer-fine:opacity-0 pointer-fine:group-hover:opacity-100 pointer-fine:focus-visible:opacity-100"
              >
                <Trash2 className="size-4.5" aria-hidden />
              </button>
            )}
          </li>
        );
      })}
    </ul>
    {deleting && <DeleteChatDialog key={deleting.id} chat={deleting} isOpen={deleting.id === chatId} remove={remove} onClose={() => setDeleting(null)} />}
    </>
  );
}
