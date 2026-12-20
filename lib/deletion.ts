import "server-only";
import { deleteImagesOf, deleteSavedImages } from "@/lib/cloudinary/delete";
import { chatStarter, contentsOf, isBusy, type Removed, removeChat, removeWorkspace, type Target } from "@/lib/data/deletion";
import { overdueIn } from "@/lib/data/generations";
import { settleJobs } from "@/lib/jobs/run";
import type { Workspace, WorkspaceId } from "@/lib/workspace";

// Images first, then the rows that name them. If it stops halfway the rows are
// still there, so doing it again finishes it.

/** Each round needs an ad to finish at just the wrong moment, so this is plenty. */
const ROUNDS = 3;
const MAX_OVERDUE = 10;

/** Whether an ad may still arrive, after settling the jobs whose server died. */
export async function stillWorking(target: Target): Promise<boolean> {
  if (!(await isBusy(target))) return false;
  await settleJobs(target.workspaceId, await overdueIn(target.workspaceId, MAX_OVERDUE));
  return isBusy(target);
}

async function empty(target: Target, remove: (deleted: Awaited<ReturnType<typeof contentsOf>>) => Promise<Removed>): Promise<"done" | "busy"> {
  for (let round = 1; round <= ROUNDS; round += 1) {
    if (await stillWorking(target)) return "busy";
    const contents = await contentsOf(target);
    await deleteSavedImages(contents.publicIds);
    if (!target.chatId) await deleteImagesOf(target.workspaceId);
    const removed = await remove(contents);
    if (removed !== "changed") return removed;
  }
  return "busy";
}

/**
 * Deletes one chat for good. In a team only the person who started it or an admin
 * may. "missing": not a chat of the open workspace. Throws when Cloudinary or the
 * database doesn't answer, and then the chat is still listed.
 */
export async function deleteChat({ workspaceId, userId }: Workspace, isAdmin: boolean, chatId: string): Promise<"done" | "busy" | "missing" | "not-allowed"> {
  const starter = await chatStarter(workspaceId, chatId);
  if (!starter) return "missing";
  if (!mayDelete({ workspaceId, userId }, isAdmin, starter)) return "not-allowed";
  return empty({ workspaceId, chatId }, (deleted) => removeChat(workspaceId, chatId, deleted));
}

/** In Personal every chat is the user's own, whoever the row says started it. */
export function mayDelete({ workspaceId, userId }: Workspace, isAdmin: boolean, starter: string | undefined): boolean {
  return isAdmin || workspaceId === userId || starter === userId;
}

/** Deletes every image and row of a workspace. Who may is the caller's question. */
export function emptyWorkspace(workspaceId: WorkspaceId): Promise<"done" | "busy"> {
  return empty({ workspaceId }, (deleted) => removeWorkspace(workspaceId, deleted));
}
