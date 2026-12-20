import { after } from "next/server";
import { z } from "zod";
import { requireWorkspace } from "@/lib/auth";
import { replyStatus } from "@/lib/data/generations";
import { settleJobs } from "@/lib/jobs/run";

// What the studio polls while a reply's ads are being made. It also settles
// jobs whose worker died, because an open chat is what notices them.

export const maxDuration = 60;

const ids = z.object({ chatId: z.uuid(), messageId: z.uuid() });

export async function GET(_request: Request, { params }: RouteContext<"/studio/[chatId]/messages/[messageId]">) {
  const { workspaceId } = await requireWorkspace();
  const parsed = ids.safeParse(await params);
  const reply = parsed.success ? await replyStatus(workspaceId, parsed.data.chatId, parsed.data.messageId) : null;
  // Not yours and not found look the same.
  if (!reply) return Response.json({ error: "Not found" }, { status: 404 });

  if (reply.overdue.length > 0) after(() => settleJobs(workspaceId, reply.overdue));
  return Response.json({ jobs: reply.jobs }, { headers: { "cache-control": "no-store" } });
}
