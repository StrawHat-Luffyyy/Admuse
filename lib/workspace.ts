// Who owns everything a user makes: the person, or the team they have open.
// A personal workspace's id is the user's own Clerk id, and a team's is its
// Clerk organization id.

/** Branded, so a plain user id can't be passed where an owner is needed. */
export type WorkspaceId = string & { readonly __brand: "WorkspaceId" };

/** The open workspace, and the person working in it. */
export type Workspace = { workspaceId: WorkspaceId; userId: string };

/** From the session only. Nothing the browser sends may name a workspace. */
export function openWorkspace(session: { userId: string; orgId?: string | null }): Workspace {
  return { workspaceId: (session.orgId ?? session.userId) as WorkspaceId, userId: session.userId };
}

export function isTeam(workspaceId: WorkspaceId): boolean {
  return workspaceId.startsWith("org_");
}
