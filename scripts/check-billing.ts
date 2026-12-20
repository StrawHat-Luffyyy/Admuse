// Proves Clerk sells the plans the pricing page shows, at the same prices.
//
//   npm run check:billing
//
// Reads only. Run it after changing lib/plans.ts or a plan in Clerk, and once
// with the production keys before launch.

import "dotenv/config";
import { createClerkClient } from "@clerk/nextjs/server";
import { readPlanIds } from "@/lib/clerk-plans";

readPlanIds(createClerkClient({ secretKey: process.env.CLERK_SECRET_KEY }))
  .then((ids) => console.log(`PASS  Clerk's plans match lib/plans.ts  (${JSON.stringify(ids)})`))
  .catch((error: unknown) => {
    console.error(`FAIL  ${error instanceof Error ? error.message : "unknown error"}`);
    process.exitCode = 1;
  });
