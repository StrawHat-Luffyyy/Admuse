// Checks that every credit in the database is explained. Reads only.
//
//   npm run audit:credits
//
// Exits with an error when a number doesn't add up. Never fix the number by
// hand: find the bug that made it.

import "dotenv/config";
import { auditCredits } from "@/lib/data/audit";
import { db } from "@/prisma/db";

async function main() {
  try {
    const findings = await auditCredits(db);
    const mismatches = findings.filter((finding) => finding.kind !== "overdue");
    const overdue = findings.filter((finding) => finding.kind === "overdue");
    for (const { kind, workspaceId, subject, detail } of mismatches) console.log(`FAIL  ${kind}: ${subject} of ${workspaceId}  (${detail})`);
    for (const { workspaceId, subject, detail } of overdue) console.log(`WARN  stuck job: ${subject} of ${workspaceId}  (${detail})`);

    const [jobs, months] = await Promise.all([db.orm.public.Generation.select("id").all(), db.orm.public.UsagePeriod.select("used").all()]);
    console.log(`\n${jobs.length} jobs and ${months.length} monthly counters: ${mismatches.length} mismatches.`);
    if (overdue.length > 0) console.log(`${overdue.length} job(s) are more than a day late, so the sweep isn't running. Run npm run sweep.`);
    if (mismatches.length > 0) process.exitCode = 1;
  } finally {
    await db.close();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "The audit stopped on an unknown error.");
  process.exitCode = 1;
});
