import type { ActionState } from "@/lib/action-state";
import type { Session } from "@/lib/auth";
import { getUsage } from "@/lib/data/studio";
import type { StudioLimits } from "@/lib/data/types";

/** The first day of the next UTC month, when the count starts again: "1 January". */
export function resetsOn(now: Date): string {
  const next = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
  return next.toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" });
}

/** What the studio shows about the plan. The server actions check it again. */
export async function studioLimits({ workspaceId, entitlements, isAdmin }: Session): Promise<StudioLimits> {
  const { left } = await getUsage(workspaceId, entitlements.generations);
  return { left, variations: entitlements.variations, ...noRoom({ entitlements, isAdmin }) };
}

/** What to say when nothing more can be made, and whether a bigger plan would help. */
function noRoom({ entitlements, isAdmin }: Pick<Session, "entitlements" | "isAdmin">): Pick<StudioLimits, "full" | "canUpgrade"> {
  const { plan, generations } = entitlements;
  if (plan === "unpaid-team") {
    return {
      full: isAdmin ? "This team needs the Team plan to make ads." : "This team needs the Team plan to make ads. Ask an admin to upgrade.",
      canUpgrade: isAdmin,
    };
  }
  return { full: `You've used all ${generations} generations this month. They reset on ${resetsOn(new Date())}.`, canUpgrade: plan === "free" };
}

/** The answer to a request the month has no room for. */
export function refusal(session: Session, left: number, needed: number): ActionState {
  const { full, canUpgrade } = noRoom(session);
  return {
    error: left === 0 ? full : `This uses ${needed} generations, and you have ${left} left this month.`,
    limit: { left, canUpgrade },
  };
}
