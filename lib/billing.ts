import "server-only";
import { createClerkClient } from "@clerk/nextjs/server";
import { cacheLife } from "next/cache";
import { type PlanIds, readPlanIds } from "@/lib/clerk-plans";
import { withTimeout } from "@/lib/cloudinary/client";

const TIMEOUT_MS = 5_000;

async function cachedPlanIds(): Promise<PlanIds> {
  "use cache";
  cacheLife("hours");
  // Not clerkClient(): it reads the request's headers, which a cached function can't.
  return withTimeout(readPlanIds(createClerkClient({ secretKey: process.env.CLERK_SECRET_KEY })), TIMEOUT_MS);
}

/** What checkout needs to sell each plan. Null when they can't be sold right now. Never throws, so prices still show. */
export async function planIds(): Promise<PlanIds | null> {
  try {
    return await cachedPlanIds();
  } catch (error) {
    console.error(`Clerk's plans couldn't be read: ${error instanceof Error ? error.message : "unknown error"}`);
    return null;
  }
}
