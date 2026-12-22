import { Suspense } from "react";
import { deleteChatAction } from "@/app/studio/actions";
import { AccountButton } from "@/components/account-button";
import { AppHeader } from "@/components/app-header";
import { ChatSidebar } from "@/components/studio/chat-sidebar";
import { ChatsDrawer } from "@/components/studio/chats-drawer";
import { RefreshOnReturn } from "@/components/studio/refresh-on-return";
import { StudioPanel } from "@/components/studio/studio-panel";
import { Skeleton } from "@/components/ui/skeleton";
import { requireWorkspace } from "@/lib/auth";
import { getUsage, listChats } from "@/lib/data/studio";
import { mayDelete } from "@/lib/deletion";
import { settleVisit } from "@/lib/jobs/visit";
import { salesOpen } from "@/lib/sales";

// Three columns from xl. Between lg and xl the chat list moves to the drawer,
// so the conversation keeps its width. The layout itself stays static (Cache Components); each part that reads the
// user's data checks the user first and streams in behind its own fallback.

async function StudioHeader() {
  const { workspaceId, entitlements } = await requireWorkspace();
  await settleVisit(workspaceId);
  const { left } = await getUsage(workspaceId, entitlements.generations);
  return (
    <AppHeader
      active="studio"
      credits={left}
      account={<AccountButton />}
      className="shrink-0"
    />
  );
}

async function StudioChats() {
  const session = await requireWorkspace();
  await settleVisit(session.workspaceId);
  const history = await listChats(session.workspaceId, session.entitlements.historyDays, (starter) => mayDelete(session, session.isAdmin, starter));
  const canUpgrade = salesOpen();
  return (
    <>
      <StudioPanel aria-label="Chats" className="max-xl:hidden">
        <ChatSidebar {...history} canUpgrade={canUpgrade} remove={deleteChatAction} />
      </StudioPanel>
      <ChatsDrawer {...history} canUpgrade={canUpgrade} remove={deleteChatAction} className="lg:col-span-2 xl:hidden" />
    </>
  );
}

function ChatsFallback() {
  return (
    <>
      <Skeleton className="h-full rounded-xl max-xl:hidden" />
      <Skeleton className="h-11 rounded-full lg:col-span-2 xl:hidden" />
    </>
  );
}

export default function StudioLayout({ children }: LayoutProps<"/studio">) {
  return (
    <div className="flex min-h-dvh flex-col gap-3 p-3 sm:gap-4 sm:p-4 lg:h-dvh lg:p-6">
      <RefreshOnReturn />
      <Suspense fallback={<Skeleton className="h-28 shrink-0 rounded-xl md:h-19" />}>
        <StudioHeader />
      </Suspense>
      <main className="grid flex-1 content-start gap-3 sm:gap-4 lg:min-h-0 lg:grid-cols-[minmax(0,1fr)_minmax(20rem,26rem)] lg:grid-rows-[auto_minmax(0,1fr)] lg:content-stretch xl:grid-cols-[17rem_minmax(0,1fr)_28rem] xl:grid-rows-[minmax(0,1fr)] min-[88rem]:grid-cols-[19rem_minmax(0,1fr)_30.5rem]">
        <Suspense fallback={<ChatsFallback />}>
          <StudioChats />
        </Suspense>
        {children}
      </main>
    </div>
  );
}
