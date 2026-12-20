import { isTeam, type WorkspaceId } from "@/lib/workspace";

/** Where a workspace's uploads live, and the tag that finds all its images when it is deleted. */
export function ownerOf(workspaceId: WorkspaceId): { folder: string; tag: string } {
  return isTeam(workspaceId)
    ? { folder: `admuse/teams/${workspaceId}`, tag: `team:${workspaceId}` }
    : { folder: `admuse/users/${workspaceId}`, tag: `user:${workspaceId}` };
}
