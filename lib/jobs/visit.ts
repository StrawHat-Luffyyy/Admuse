import "server-only";
import { setTimeout as sleep } from "node:timers/promises";
import { cache } from "react";
import { after, connection } from "next/server";
import { overdueIn } from "@/lib/data/generations";
import { settleJobs } from "@/lib/jobs/run";
import type { WorkspaceId } from "@/lib/workspace";

const MAX_JOBS = 10;
const MAX_WAIT_MS = 5_000;

/** Finishes or refunds a workspace's jobs whose server died. Almost always there are none, and this is one read. */
export async function settleWorkspace(workspaceId: WorkspaceId): Promise<void> {
  const overdue = await overdueIn(workspaceId, MAX_JOBS);
  if (overdue.length > 0) await settleJobs(workspaceId, overdue);
}

/**
 * Every part of a studio page awaits this after requireWorkspace() and before it
 * reads anything, so the credits and ads are right at first sight. cache() gives
 * them one shared run per request. It waits a few seconds at most: after that the
 * page shows the old numbers and the work finishes behind it. Never throws, so a
 * failed cleanup can't break the page.
 */
export const settleVisit = cache(async (workspaceId: WorkspaceId): Promise<void> => {
  await connection();
  const work = settleWorkspace(workspaceId).catch((error: unknown) => {
    console.error(`A visit couldn't settle late jobs: ${error instanceof Error ? error.message : "unknown error"}`);
  });
  const timer = new AbortController();
  const inTime = await Promise.race([
    work.then(() => true),
    sleep(MAX_WAIT_MS, false, { signal: timer.signal }).catch(() => false),
  ]);
  timer.abort();
  if (!inTime) after(() => work);
});
