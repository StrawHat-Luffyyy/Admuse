import { after } from "next/server";
import { z } from "zod";
import { requireWorkspace } from "@/lib/auth";
import { fillStatus } from "@/lib/data/generations";
import { settleJobs } from "@/lib/jobs/run";

// What the studio polls while an ad is being extended to 16:9. It answers like
// the route for a reply's ads, and settles a fill whose worker died.

export const maxDuration = 60;

const ids = z.object({ chatId: z.uuid(), jobId: z.uuid() });

export async function GET(_request: Request, { params }: RouteContext<"/studio/[chatId]/fills/[jobId]">) {
  const { workspaceId } = await requireWorkspace();
  const parsed = ids.safeParse(await params);
  const fill = parsed.success ? await fillStatus(workspaceId, parsed.data.chatId, parsed.data.jobId) : null;
  // Not yours and not found look the same.
  if (!fill) return Response.json({ error: "Not found" }, { status: 404 });

  if (fill.overdue.length > 0) after(() => settleJobs(workspaceId, fill.overdue));
  return Response.json({ jobs: fill.jobs }, { headers: { "cache-control": "no-store" } });
}
