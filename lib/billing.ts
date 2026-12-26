import "server-only";
import { createClerkClient } from "@clerk/nextjs/server";
import { connection } from "next/server";
import { type PlanIds, readPlanIds } from "@/lib/clerk-plans";
import { withTimeout } from "@/lib/cloudinary/client";
import { reasonOf } from "@/lib/log";

const TIMEOUT_MS = 5_000;
/** How long the plan ids are reused, per server instance. */
const PLANS_TTL_MS = 60 * 60 * 1_000;

// A plain per-instance cache, not a "use cache" function: Next compiles those
// into server references with a stable action id that its action handler runs on
// a bare POST without a session, so a "use cache" read is reachable
// unauthenticated. A normal function reading this value has no such reference
// (plan 21). The pending promise is stored, so concurrent callers share one read
// and a failure is not kept.
let plans: { at: number; value: Promise<PlanIds> } | undefined;

/** What checkout needs to sell each plan. Null when they can't be sold right now. Never throws, so prices still show. */
export async function planIds(): Promise<PlanIds | null> {
  // Before the clock is read, and outside the try, which would catch the signal that stops a prerender here.
  await connection();
  try {
    const now = Date.now();
    if (!plans || now - plans.at > PLANS_TTL_MS) {
      // App-level read, so a bare client with the secret, not clerkClient().
      const value = withTimeout(readPlanIds(createClerkClient({ secretKey: process.env.CLERK_SECRET_KEY })), TIMEOUT_MS);
      plans = { at: now, value };
      value.catch(() => {
        if (plans?.value === value) plans = undefined;
      });
    }
    return await plans.value;
  } catch (error) {
    console.error(`Clerk's plans couldn't be read: ${reasonOf(error)}`);
    return null;
  }
}
