import { notFound } from "next/navigation";
import { Suspense } from "react";
import { retryAction, selectVariationAction, sendMessageAction } from "@/app/studio/actions";
import { WorkspaceFallback } from "@/app/studio/_workspace-fallback";
import { ChatWorkspace } from "@/components/studio/chat-workspace";
import { requireWorkspace } from "@/lib/auth";
import { getChat } from "@/lib/data/studio";

// Ads are made in after(), inside the request's time limit (lib/jobs/run.ts gives up at 120 s).
export const maxDuration = 150;

export async function generateMetadata({ params }: PageProps<"/studio/[chatId]">) {
  const { workspaceId } = await requireWorkspace();
  const chat = await getChat(workspaceId, (await params).chatId);
  return { title: chat ? `${chat.title} · AdMuse` : "AdMuse" };
}

async function ChatContent({ params }: { params: PageProps<"/studio/[chatId]">["params"] }) {
  const { workspaceId } = await requireWorkspace();
  const { chatId } = await params;
  const chat = await getChat(workspaceId, chatId);
  // Not yours and not found look the same.
  if (!chat) notFound();

  return (
    <ChatWorkspace
      key={chat.id}
      chat={chat}
      send={sendMessageAction.bind(null, chat.id)}
      retry={retryAction.bind(null, chat.id)}
      select={selectVariationAction.bind(null, chat.id)}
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
