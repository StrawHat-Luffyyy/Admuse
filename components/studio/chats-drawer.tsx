"use client";

import { PortalProvider } from "@clerk/nextjs/preview";
import { PanelLeft } from "lucide-react";
import { useParams } from "next/navigation";
import { useRef, useState } from "react";
import type { RemoveChat } from "@/components/studio/chat-list";
import { ChatSidebar } from "@/components/studio/chat-sidebar";
import { IconButton } from "@/components/ui/icon-button";
import { Sheet } from "@/components/ui/sheet";
import { cn } from "@/lib/cn";
import type { ChatHistory } from "@/lib/data/types";

/** Phones and tablets: a bar with the chat's title and a button that opens the chat list. */
export function ChatsDrawer({ chats, hidden, canUpgrade, remove, className }: ChatHistory & { canUpgrade: boolean; remove: RemoveChat; className?: string }) {
  const [open, setOpen] = useState(false);
  const portalRef = useRef<HTMLDivElement>(null);
  const { chatId } = useParams<{ chatId?: string }>();
  const title = chats.find((chat) => chat.id === chatId)?.title ?? "New chat";

  return (
    <div className={cn("flex items-center gap-3", className)}>
      <IconButton icon={PanelLeft} label="Chats" onClick={() => setOpen(true)} aria-expanded={open} />
      <h1 className="truncate font-display text-nav uppercase">{title}</h1>
      <Sheet open={open} onClose={() => setOpen(false)} title="Chats">
        {/* The sheet is a modal <dialog> in the top layer, so Clerk's account
            menu and its dialogs must portal inside it or they render behind the backdrop. The menu is
            wider than the sheet by default, so it takes the width of the list. */}
        <div ref={portalRef} className="flex h-full flex-col px-4 pb-4 [&_.cl-switcher-popover]:w-72 [&_.cl-switcher-popover]:min-w-0">
          <PortalProvider container={portalRef}>
            <ChatSidebar chats={chats} hidden={hidden} canUpgrade={canUpgrade} remove={remove} onNavigate={() => setOpen(false)} />
          </PortalProvider>
        </div>
      </Sheet>
    </div>
  );
}
