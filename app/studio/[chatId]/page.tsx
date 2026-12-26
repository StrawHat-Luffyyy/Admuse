import { cache, Suspense } from "react";
import { fillAction, retryAction, saveHeadlineAction, selectVariationAction, sendMessageAction, upscaleAction } from "@/app/studio/actions";
import { WorkspaceFallback } from "@/app/studio/_workspace-fallback";
import { ChatNotFound, ChatTooOld } from "@/components/studio/chat-not-found";
import { ChatWorkspace } from "@/components/studio/chat-workspace";
import { requireWorkspace } from "@/lib/auth";
import { getChat } from "@/lib/data/studio";
import { settleVisit } from "@/lib/jobs/visit";
import { studioLimits } from "@/lib/limits";
import { salesOpen } from "@/lib/sales";
import { senderNames } from "@/lib/senders";
import { isTeam } from "@/lib/workspace";

// Ads are made in after(), inside the request's time limit (lib/jobs/run.ts gives up at 120 s).
export const maxDuration = 150;

/** The title and the page both need the chat, so one render reads it once, after late jobs are settled. */
const openChat = cache(async (chatId: string) => {
  const { workspaceId, entitlements } = await requireWorkspace();
  await settleVisit(workspaceId);
  return getChat(workspaceId, chatId, entitlements);
});

export async function generateMetadata({ params }: PageProps<"/studio/[chatId]">) {
  await requireWorkspace();
  const chat = await openChat((await params).chatId);
  return chat && chat !== "hidden" ? { title: `${chat.title} · AdMuse` } : { title: "AdMuse", robots: { index: false } };
}

async function ChatContent({ params }: { params: PageProps<"/studio/[chatId]">["params"] }) {
  const session = await requireWorkspace();
  const { workspaceId, userId, entitlements } = session;
  const { chatId } = await params;
  await settleVisit(workspaceId);
  const [chat, limits] = await Promise.all([openChat(chatId), studioLimits(session)]);
  // Not yours and not found look the same.
  if (!chat) return <ChatNotFound />;
  if (chat === "hidden") return <ChatTooOld days={entitlements.historyDays ?? 0} canUpgrade={salesOpen()} />;
  const senderIds = chat.messages.flatMap((message) => message.senderId ?? []);
  const senders = isTeam(workspaceId) ? await senderNames(senderIds, userId) : undefined;

  return (
    <ChatWorkspace
      key={chat.id}
      chat={chat}
      senders={senders}
      limits={limits}
      send={sendMessageAction.bind(null, chat.id)}
      retry={retryAction.bind(null, chat.id)}
      select={selectVariationAction.bind(null, chat.id)}
      extend={fillAction.bind(null, chat.id)}
      upscale={upscaleAction.bind(null, chat.id)}
      saveHeadline={saveHeadlineAction.bind(null, chat.id)}
    />
  );
}

export default function ChatPage({ params }: PageProps<"/studio/[chatId]">) {
  return (
    <Suspense fallback={<WorkspaceFallback />}>
      <ChatContent params={params} />
    </Suspense>
  );
}
