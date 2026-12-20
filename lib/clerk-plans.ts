import type { createClerkClient } from "@clerk/nextjs/server";
import { PLANS } from "@/lib/plans";

// The plans as Clerk sells them. Clerk's checkout needs a plan's id, which is
// different in each Clerk instance, so ids are found by slug. Apart from
// lib/billing.ts, so that npm run check:billing can run it outside Next.

type PaidPlan = "pro" | "team";
export type PlanIds = Record<PaidPlan, string>;

const PAYER: Record<PaidPlan, "user" | "org"> = { pro: "user", team: "org" };

/** Throws unless Clerk sells the plans the pricing page shows, at the same prices, to the same kind of buyer. */
export async function readPlanIds(clerk: ReturnType<typeof createClerkClient>): Promise<PlanIds> {
  async function idOf(key: PaidPlan): Promise<string> {
    const { name, price } = PLANS[key];
    const { data } = await clerk.billing.getPlanList({ payerType: PAYER[key], limit: 100 });
    const plan = data.find((candidate) => candidate.slug === key);
    if (!plan) throw new Error(`Clerk has no ${PAYER[key]} plan called "${key}".`);
    const { amount, currency } = plan.fee ?? { amount: 0, currency: "none" };
    if (amount !== price * 100 || currency.toLowerCase() !== "usd") {
      throw new Error(`${name} is $${price} in lib/plans.ts, but ${amount} cents (${currency}) in Clerk.`);
    }
    return plan.id;
  }
  const [pro, team] = await Promise.all([idOf("pro"), idOf("team")]);
  return { pro, team };
}
