import type { ActionState } from "@/lib/action-state";
import type { Session } from "@/lib/auth";
import { getUsage } from "@/lib/data/studio";
import type { TooMany } from "@/lib/data/generations";
import type { StudioLimits } from "@/lib/data/types";
import { salesOpen } from "@/lib/sales";

/** The first day of the next UTC month, when the count starts again: "1 January". */
export function resetsOn(now: Date): string {
  const next = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
  return next.toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" });
}

/** What the studio shows about the plan. The server actions check it again. */
export async function studioLimits({ workspaceId, entitlements, isAdmin }: Session): Promise<StudioLimits> {
  const { left } = await getUsage(workspaceId, entitlements.generations);
  return { left, variations: entitlements.variations, canUpscale: entitlements.hdDownload, ...noRoom({ entitlements, isAdmin }) };
}

/** What to say when nothing more can be made, and whether a bigger plan would help. */
export function noRoom({ entitlements, isAdmin }: Pick<Session, "entitlements" | "isAdmin">): Pick<StudioLimits, "full" | "canUpgrade"> {
  const { plan, generations } = entitlements;
  if (plan === "unpaid-team") {
    if (!salesOpen()) return { full: "Teams can't make ads yet. Switch to Personal in the account menu.", canUpgrade: false };
    return {
      full: isAdmin ? "This team needs the Team plan to make ads." : "This team needs the Team plan to make ads. Ask an admin to upgrade.",
      canUpgrade: isAdmin,
    };
  }
  return { full: `You've used all ${generations} generations this month. They reset on ${resetsOn(new Date())}.`, canUpgrade: plan === "free" && salesOpen() };
}

/** The answer to a request the month has no room for, or that Free can't make today. */
export function refusal(session: Session, { left, freeFull }: TooMany, needed: number): ActionState {
  if (freeFull) {
    const canUpgrade = salesOpen();
    return { error: `Today's free ads are used up. Try again tomorrow${canUpgrade ? ", or upgrade to make yours now" : ""}.`, limit: { left: 0, canUpgrade } };
  }
  const { full, canUpgrade } = noRoom(session);
  return {
    error: left === 0 ? full : `This uses ${needed} generations, and you have ${left} left this month.`,
    limit: { left, canUpgrade },
  };
}
