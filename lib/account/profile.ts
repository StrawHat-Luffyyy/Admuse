import "server-only";
import { clerkClient } from "@clerk/nextjs/server";
import { isGone, type TeamsLeft, teamsLeftBy } from "@/lib/account/delete";
import { withTimeout } from "@/lib/cloudinary/client";
import { isTeam, type Workspace } from "@/lib/workspace";

// What the profile page shows about a person. Clerk owns all of it, so it is read
// when shown and never saved.

const TIMEOUT_MS = 5_000;

export type Profile = {
  name: string;
  email: string;
  /** Null when they haven't added a picture. */
  picture: string | null;
  /** "Oct 2026" */
  memberSince: string;
  hasPassword: boolean;
  /** Accounts they can sign in with, such as google. */
  connections: { provider: string; label: string }[];
};

/** Null when the account was deleted: a session token works for up to a minute longer. */
export async function getProfile(userId: string): Promise<Profile | null> {
  const clerk = await clerkClient();
  const user = await withTimeout(clerk.users.getUser(userId), TIMEOUT_MS).catch((error: unknown) => {
    if (isGone(error)) return null;
    throw error;
  });
  if (!user) return null;
  const email = user.primaryEmailAddress?.emailAddress ?? user.emailAddresses[0]?.emailAddress ?? "";
  const providers = new Set(user.externalAccounts.map((account) => account.provider.replace(/^oauth_/, "")));
  return {
    name: user.fullName ?? user.username ?? email.split("@")[0] ?? "",
    email,
    picture: user.hasImage ? user.imageUrl : null,
    memberSince: new Date(user.createdAt).toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" }),
    hasPassword: user.passwordEnabled,
    connections: [...providers].map((provider) => ({ provider, label: provider.charAt(0).toUpperCase() + provider.slice(1) })),
  };
}

export type BillingDate = { label: "Next billing date" | "Ends on"; date: string };

function day(time: number): string {
  return new Date(time).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
}

/** When the open workspace pays next, or stops. Null when Clerk can't say: the page works without it. */
export async function getBillingDate({ workspaceId, userId }: Workspace): Promise<BillingDate | null> {
  try {
    const { billing } = await clerkClient();
    const subscription = await withTimeout(
      isTeam(workspaceId) ? billing.getOrganizationBillingSubscription(workspaceId) : billing.getUserBillingSubscription(userId),
      TIMEOUT_MS,
    );
    const paid = subscription.subscriptionItems.find((item) => item.status !== "ended" && item.status !== "upcoming" && item.plan?.hasBaseFee);
    if (!paid) return null;
    if (paid.canceledAt) return paid.periodEnd ? { label: "Ends on", date: day(paid.periodEnd) } : null;
    const next = paid.nextPayment?.date ?? subscription.nextPayment?.date ?? paid.periodEnd;
    return next ? { label: "Next billing date", date: day(next) } : null;
  } catch (error) {
    console.error(`The billing date couldn't be read: ${error instanceof Error ? error.message : "unknown error"}`);
    return null;
  }
}

/** Null in Personal. */
export async function getTeamName({ workspaceId }: Workspace): Promise<string | null> {
  if (!isTeam(workspaceId)) return null;
  try {
    const clerk = await clerkClient();
    return (await withTimeout(clerk.organizations.getOrganization({ organizationId: workspaceId }), TIMEOUT_MS)).name;
  } catch (error) {
    console.error(`The team's name couldn't be read: ${error instanceof Error ? error.message : "unknown error"}`);
    return "Your team";
  }
}

/** Null when Clerk can't say. Then the account can't be deleted right now, because nobody could be warned. */
export async function getTeamsLeft(userId: string): Promise<TeamsLeft | null> {
  try {
    return await teamsLeftBy(await clerkClient(), userId);
  } catch (error) {
    console.error(`Teams couldn't be read: ${error instanceof Error ? error.message : "unknown error"}`);
    return null;
  }
}
