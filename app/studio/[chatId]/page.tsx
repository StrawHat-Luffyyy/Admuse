import { Suspense } from "react";
import { fillAction, retryAction, saveHeadlineAction, selectVariationAction, sendMessageAction } from "@/app/studio/actions";
import { WorkspaceFallback } from "@/app/studio/_workspace-fallback";
import { ChatNotFound } from "@/components/studio/chat-not-found";
import { ChatWorkspace } from "@/components/studio/chat-workspace";
import { requireWorkspace } from "@/lib/auth";
import { getChat } from "@/lib/data/studio";
import { senderNames } from "@/lib/senders";
import { isTeam } from "@/lib/workspace";

// Ads are made in after(), inside the request's time limit (lib/jobs/run.ts gives up at 120 s).
export const maxDuration = 150;

export async function generateMetadata({ params }: PageProps<"/studio/[chatId]">) {
  const { workspaceId } = await requireWorkspace();
  const chat = await getChat(workspaceId, (await params).chatId);
  return chat ? { title: `${chat.title} · AdMuse` } : { title: "AdMuse", robots: { index: false } };
}

async function ChatContent({ params }: { params: PageProps<"/studio/[chatId]">["params"] }) {
  const { workspaceId, userId } = await requireWorkspace();
  const { chatId } = await params;
  const chat = await getChat(workspaceId, chatId);
  // Not yours and not found look the same.
  if (!chat) return <ChatNotFound />;
  const senderIds = chat.messages.flatMap((message) => message.senderId ?? []);
  const senders = isTeam(workspaceId) ? await senderNames(senderIds, userId) : undefined;

  return (
    <ChatWorkspace
      key={chat.id}
      chat={chat}
      senders={senders}
      send={sendMessageAction.bind(null, chat.id)}
      retry={retryAction.bind(null, chat.id)}
      select={selectVariationAction.bind(null, chat.id)}
      extend={fillAction.bind(null, chat.id)}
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
