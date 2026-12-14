import { Suspense } from "react";
import { AppHeader } from "@/components/app-header";
import { ChatSidebar } from "@/components/studio/chat-sidebar";
import { ChatsDrawer } from "@/components/studio/chats-drawer";
import { StudioPanel } from "@/components/studio/studio-panel";
import { Skeleton } from "@/components/ui/skeleton";
import { requireUserId } from "@/lib/auth";
import { getUsage, listChats } from "@/lib/data/studio";

// The layout itself stays static (Cache Components); each part that reads the
// user's data checks the user first and streams in behind its own fallback.

async function StudioHeader() {
  const userId = await requireUserId();
  const usage = await getUsage(userId);
  return (
    <AppHeader
      active="studio"
      credits={Math.max(0, usage.limit - usage.used)}
      avatar={{ src: "/sample/avatar.png", alt: "Your account" }}
      className="shrink-0"
    />
  );
}

async function StudioChats() {
  const userId = await requireUserId();
  const chats = await listChats(userId);
  return (
    <>
      <StudioPanel aria-label="Chats" className="max-lg:hidden">
        <ChatSidebar chats={chats} />
      </StudioPanel>
      <ChatsDrawer chats={chats} className="lg:hidden" />
    </>
  );
}

function ChatsFallback() {
  return (
    <>
      <Skeleton className="h-full rounded-xl max-lg:hidden" />
      <Skeleton className="h-11 rounded-full lg:hidden" />
    </>
  );
}

export default function StudioLayout({ children }: LayoutProps<"/studio">) {
  return (
    <div className="flex min-h-dvh flex-col gap-3 p-3 sm:gap-4 sm:p-4 lg:h-dvh lg:p-6">
      <Suspense fallback={<Skeleton className="h-28 shrink-0 rounded-xl md:h-19" />}>
        <StudioHeader />
      </Suspense>
      <main className="grid flex-1 content-start gap-3 sm:gap-4 lg:min-h-0 lg:grid-cols-[19rem_minmax(0,1fr)_30.5rem] lg:content-stretch">
        <Suspense fallback={<ChatsFallback />}>
          <StudioChats />
        </Suspense>
        {children}
      </main>
    </div>
  );
}
