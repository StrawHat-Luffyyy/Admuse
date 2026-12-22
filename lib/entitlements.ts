// What the open workspace may do. This is the only code that asks Clerk for a
// plan. Clerk says which plan, and lib/plans.ts says what it includes.

import { PLANS, type PlanKey } from "@/lib/plans";
import { freeImagesPerDay } from "@/lib/rate-limits";

export type Entitlements = {
  plan: PlanKey | "unpaid-team";
  /** Per UTC calendar month. 0 means the workspace can't make anything. */
  generations: number;
  /** Ads made for each prompt. */
  variations: number;
  hdDownload: boolean;
  /** How far back chats go. null means every chat. */
  historyDays: number | null;
};

/** What a request may spend. Free also has daily caps, because a new account costs nothing to make. */
export type Allowance = {
  /** The workspace's generations per month. */
  limit: number;
  /** All workspaces with the same pool share perDay images. Null for a paid plan. */
  free: { pool: string; perDay: number } | null;
};

export function allowanceOf({ plan, generations }: Entitlements): Allowance {
  return { limit: generations, free: plan === "free" ? { pool: "all", perDay: freeImagesPerDay() } : null };
}

function includedIn(key: PlanKey): Entitlements {
  const { generations, variations, hdDownload, historyDays } = PLANS[key];
  return { plan: key, generations, variations, hdDownload, historyDays };
}

type ClerkSession = { orgId?: string | null; has: (check: { plan: string }) => boolean };

/**
 * From the session of this request only. Each check names its scope: without
 * "user:" or "org:", Clerk matches a person's plan and a team's alike, so a
 * personal Pro plan could unlock an unpaid team.
 */
export function entitlementsOf({ orgId, has }: ClerkSession): Entitlements {
  if (!orgId) return includedIn(has({ plan: "user:pro" }) ? "pro" : "free");
  if (has({ plan: "org:team" })) return includedIn("team");
  // Inviting people needs no plan. Making ads does, or one person could make many free teams.
  return { ...includedIn("free"), plan: "unpaid-team", generations: 0 };
}
