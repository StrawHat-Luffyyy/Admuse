import "server-only";
import type { clerkClient } from "@clerk/nextjs/server";
import { withTimeout } from "@/lib/cloudinary/client";
import { emptyWorkspace, stillWorking } from "@/lib/deletion";
import { openWorkspace, type WorkspaceId } from "@/lib/workspace";

// Deletes a person. Every step can be repeated, and the Clerk account goes last:
// it is what lets them sign in and press the button again when a step fails.

const TIMEOUT_MS = 10_000;
/** The most Clerk returns at once. */
const PAGE = 500;

/** Passed in, because Clerk's Next.js package can't be loaded by the check script. */
type Clerk = Awaited<ReturnType<typeof clerkClient>>;

/** Clerk has no such person, team or plan. */
export function isGone(error: unknown): boolean {
  return (error as { status?: number } | null)?.status === 404;
}

/** Deleting what isn't there has worked. */
async function unlessGone(call: Promise<unknown>): Promise<void> {
  await withTimeout(call, TIMEOUT_MS).catch((error: unknown) => {
    if (!isGone(error)) throw error;
  });
}

export type Team = { id: string; name: string };

/** What happens to the teams this person is in. The rest of their teams just lose a member. */
export type TeamsLeft = {
  /** They are its only member, so it is deleted with them. */
  alone: Team[];
  /** Others stay, but nobody can manage it. */
  noAdmin: Team[];
};

export async function teamsLeftBy(clerk: Clerk, userId: string): Promise<TeamsLeft> {
  const mine = await withTimeout(clerk.users.getOrganizationMembershipList({ userId, limit: PAGE }), TIMEOUT_MS).then(
    ({ data }) => data,
    (error: unknown) => {
      // A second press of the button can arrive after the first one finished.
      if (isGone(error)) return [];
      throw error;
    },
  );
  const left: TeamsLeft = { alone: [], noAdmin: [] };
  await Promise.all(
    mine.map(async ({ organization: { id, name } }) => {
      const { data: members } = await withTimeout(clerk.organizations.getOrganizationMembershipList({ organizationId: id, limit: PAGE }), TIMEOUT_MS);
      const others = members.filter((member) => member.publicUserData?.userId !== userId);
      if (others.length === 0) left.alone.push({ id, name });
      else if (!others.some((member) => member.role === "org:admin")) left.noAdmin.push({ id, name });
    }),
  );
  return left;
}

/** Cancels whatever would be paid for again. Already canceled, or never bought, has nothing to do. */
async function stopPaying(clerk: Clerk, payer: { userId: string } | { teamId: string }, endNow: boolean): Promise<void> {
  const read = "userId" in payer ? clerk.billing.getUserBillingSubscription(payer.userId) : clerk.billing.getOrganizationBillingSubscription(payer.teamId);
  const subscription = await withTimeout(read, TIMEOUT_MS).catch((error: unknown) => {
    if (isGone(error)) return null;
    throw error;
  });
  for (const item of subscription?.subscriptionItems ?? []) {
    if (item.status === "ended" || item.canceledAt || !item.plan?.hasBaseFee) continue;
    await withTimeout(clerk.billing.cancelSubscriptionItem(item.id, { endNow }), TIMEOUT_MS);
  }
}

/** An ad is still being made, so nothing (more) can be deleted yet. */
export class StillWorking extends Error {}

/** A team would be deleted that the person wasn't told about, because its last other member just left. */
export class TeamsChanged extends Error {}

function must(result: "done" | "busy") {
  if (result === "busy") throw new StillWorking();
}

function teamWorkspace(userId: string, teamId: string): WorkspaceId {
  return openWorkspace({ userId, orgId: teamId }).workspaceId;
}

export type Step = "checked" | "billing" | "teams" | "data" | "account";

/**
 * The steps in order, naming each one once it is done. It throws at the first that
 * fails, and running it again from the start finishes the job. Chats in teams that
 * go on belong to the team, so they are never touched. agreedTeams: the ids of the
 * teams the person was told would be deleted.
 */
export async function* deletionSteps(clerk: Clerk, userId: string, agreedTeams: string[]): AsyncGenerator<Step, void> {
  const personal = openWorkspace({ userId }).workspaceId;
  const { alone, noAdmin } = await teamsLeftBy(clerk, userId);
  if (alone.some((team) => !agreedTeams.includes(team.id))) throw new TeamsChanged();
  // Before anything is changed, so being too early costs nothing.
  const targets = [personal, ...alone.map((team) => teamWorkspace(userId, team.id))];
  if ((await Promise.all(targets.map((workspaceId) => stillWorking({ workspaceId })))).includes(true)) throw new StillWorking();
  yield "checked";

  // First, so nobody pays for an account that is half gone.
  for (const team of noAdmin) await stopPaying(clerk, { teamId: team.id }, false);
  for (const team of alone) await stopPaying(clerk, { teamId: team.id }, true);
  await stopPaying(clerk, { userId }, true);
  yield "billing";

  for (const team of alone) {
    // Somebody may have accepted an invitation since. Then it is their team too.
    const { alone: now } = await teamsLeftBy(clerk, userId);
    if (!now.some(({ id }) => id === team.id)) continue;
    must(await emptyWorkspace(teamWorkspace(userId, team.id)));
    await unlessGone(clerk.organizations.deleteOrganization(team.id));
  }
  yield "teams";

  must(await emptyWorkspace(personal));
  yield "data";

  await unlessGone(clerk.users.deleteUser(userId));
  yield "account";
}
