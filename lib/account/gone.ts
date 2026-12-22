import "server-only";
import type { clerkClient } from "@clerk/nextjs/server";
import { withTimeout } from "@/lib/cloudinary/client";
import { isTeam, type WorkspaceId } from "@/lib/workspace";

// Finds workspaces whose person or team no longer exists in Clerk, for example
// because they were deleted in its dashboard. Their data is deleted for good
// afterwards, so only a clear "no such person" counts: an error, a timeout or an
// empty list never does.

const TIMEOUT_MS = 10_000;
/** The most ids Clerk looks up at once. */
const PER_CALL = 100;

type Clerk = Awaited<ReturnType<typeof clerkClient>>;
/** The four reads used here, so the check script can stand in for Clerk. */
export type Directory = {
  users: Pick<Clerk["users"], "getUserList" | "getUser">;
  organizations: Pick<Clerk["organizations"], "getOrganizationList" | "getOrganization">;
};

/** Fixtures and the check scripts' people have other ids, and Clerk is never asked about those. */
const CLERK_ID = /^(?:user|org)_[0-9A-Za-z]{27}$/;

/** Clerk's own code as well as the status, because a wrong address or a switched off feature can also be a 404. */
function saysGone(error: unknown): boolean {
  const { status, errors } = (error ?? {}) as { status?: number; errors?: { code?: string }[] };
  return status === 404 && errors?.[0]?.code === "resource_not_found";
}

async function listed(clerk: Directory, ids: WorkspaceId[]): Promise<string[]> {
  const [teams, users] = [ids.filter(isTeam), ids.filter((id) => !isTeam(id))];
  const found: string[] = [];
  for (let start = 0; start < users.length; start += PER_CALL) {
    const { data } = await withTimeout(clerk.users.getUserList({ userId: users.slice(start, start + PER_CALL), limit: PER_CALL }), TIMEOUT_MS);
    found.push(...data.map((user) => user.id));
  }
  for (let start = 0; start < teams.length; start += PER_CALL) {
    const { data } = await withTimeout(clerk.organizations.getOrganizationList({ organizationId: teams.slice(start, start + PER_CALL), limit: PER_CALL }), TIMEOUT_MS);
    found.push(...data.map((team) => team.id));
  }
  return found;
}

/** The first of these whose owner is gone, max at most. Throws when Clerk doesn't answer. */
export async function goneOwners(clerk: Directory, workspaceIds: WorkspaceId[], max: number): Promise<WorkspaceId[]> {
  const ids = workspaceIds.filter((id) => CLERK_ID.test(id));
  if (ids.length === 0) return [];
  const known = new Set(await listed(clerk, ids));
  if (!ids.some((id) => known.has(id))) {
    // That means the keys of another Clerk instance, not that everybody left.
    console.log(`Clerk knows none of ${ids.length} workspaces, so all of them are left alone.`);
    return [];
  }
  const gone: WorkspaceId[] = [];
  for (const id of ids) {
    if (known.has(id)) continue;
    if (gone.length === max) break;
    const ask = isTeam(id) ? clerk.organizations.getOrganization({ organizationId: id }) : clerk.users.getUser(id);
    const isGone = await withTimeout<unknown>(ask, TIMEOUT_MS).then(
      () => false,
      (error: unknown) => {
        if (saysGone(error)) return true;
        throw error;
      },
    );
    if (isGone) gone.push(id);
  }
  return gone;
}
