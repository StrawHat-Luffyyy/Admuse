import { after } from "next/server";
import { z } from "zod";
import { requireWorkspace } from "@/lib/auth";
import { extraStatus } from "@/lib/data/generations";
import { settleDue } from "@/lib/jobs/run";

// What the studio polls while an ad is being extended to 16:9 or 9:16, or upscaled. It answers
// like the route for a reply's ads, and settles a job whose worker died.

export const maxDuration = 60;

const ids = z.object({ chatId: z.uuid(), jobId: z.uuid() });

export async function GET(_request: Request, { params }: RouteContext<"/studio/[chatId]/jobs/[jobId]">) {
  const { workspaceId } = await requireWorkspace();
  const parsed = ids.safeParse(await params);
  const job = parsed.success ? await extraStatus(workspaceId, parsed.data.chatId, parsed.data.jobId) : null;
  // Not yours and not found look the same.
  if (!job) return Response.json({ error: "Not found" }, { status: 404 });

  if (job.overdue.length > 0) after(() => settleDue(workspaceId, job.overdue));
  return Response.json({ jobs: job.jobs }, { headers: { "cache-control": "no-store" } });
}
