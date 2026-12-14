"use client";

import { PanelLeft } from "lucide-react";
import { useParams } from "next/navigation";
import { useState } from "react";
import { ChatSidebar } from "@/components/studio/chat-sidebar";
import { IconButton } from "@/components/ui/icon-button";
import { Sheet } from "@/components/ui/sheet";
import { cn } from "@/lib/cn";
import type { ChatSummary } from "@/lib/data/types";

/** Phones and tablets: a bar with the chat's title and a button that opens the chat list. */
export function ChatsDrawer({ chats, className }: { chats: ChatSummary[]; className?: string }) {
  const [open, setOpen] = useState(false);
  const { chatId } = useParams<{ chatId?: string }>();
  const title = chats.find((chat) => chat.id === chatId)?.title ?? "New chat";

  return (
    <div className={cn("flex items-center gap-3", className)}>
      <IconButton icon={PanelLeft} label="Chats" onClick={() => setOpen(true)} aria-expanded={open} />
      <h1 className="truncate font-display text-nav uppercase">{title}</h1>
      <Sheet open={open} onClose={() => setOpen(false)} title="Chats">
        <div className="flex h-full flex-col px-4 pb-4">
          <ChatSidebar chats={chats} onNavigate={() => setOpen(false)} />
        </div>
      </Sheet>
    </div>
  );
}
