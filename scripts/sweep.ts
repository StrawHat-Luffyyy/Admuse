// Runs the daily cleanup by hand: settles late jobs of every workspace, audits the
// credits, and deletes late pictures, the data of people and teams who are gone from
// Clerk, and uploads no chat uses.
//
//   npm run sweep
//   npm run sweep -- --list   shows which owners' data and uploads would go, and deletes nothing
//
// The same code as app/api/cron/sweep. Safe to repeat. Starts nothing paid.

import "dotenv/config";
import { createClerkClient } from "@clerk/backend";
import { needsAttention, sweep, sweepList } from "@/lib/jobs/sweep";
import { reasonOf } from "@/lib/log";
import { db } from "@/prisma/db";

async function main() {
  const clerk = createClerkClient({ secretKey: process.env.CLERK_SECRET_KEY });
  if (process.argv.includes("--list")) {
    const { owners, uploads } = await sweepList(clerk);
    console.log(`Owners gone from Clerk, whose workspace would be emptied: ${owners.length}`);
    for (const id of owners) console.log(`  ${id}`);
    console.log(`Uploads older than a day that no chat uses: ${uploads.length}`);
    for (const { publicId, resourceType, createdAt } of uploads) console.log(`  ${resourceType}  ${createdAt.toISOString()}  ${publicId}`);
    console.log("Nothing was deleted.");
  } else if (needsAttention(await sweep(clerk))) {
    console.error("Something needs a look, see above. For credits, npm run audit:credits says more.");
    process.exitCode = 1;
  }
}

main()
  .catch((error: unknown) => {
    console.error(`The sweep stopped: ${reasonOf(error)}`);
    process.exitCode = 1;
  })
  .finally(() => db.close());
