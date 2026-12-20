// Runs the daily cleanup by hand: settles late jobs of every workspace and
// deletes pictures that arrived after their job failed.
//
//   npm run sweep
//
// The same code as app/api/cron/sweep. Safe to repeat. Starts nothing paid.

import "dotenv/config";
import { sweep } from "@/lib/jobs/sweep";
import { db } from "@/prisma/db";

sweep()
  .catch((error: unknown) => {
    // Cloudinary's errors carry the request options, so print the message only.
    const { message, error: inner } = (error ?? {}) as { message?: string; error?: { message?: string } };
    console.error(`The sweep stopped: ${message ?? inner?.message ?? "unknown error"}`);
    process.exitCode = 1;
  })
  .finally(() => db.close());
