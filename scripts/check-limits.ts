// Proves the rate limits hold when many requests come at once.
//
//   npm run check:limits
//
// Uses the real database with made-up users and removes their rows and counters.
// It never starts a generation, so it costs nothing.

import "dotenv/config";
import { randomUUID } from "node:crypto";
import { take } from "@/lib/data/rate-limits";
import { db } from "@/prisma/db";

const run = randomUUID().slice(0, 8);
let failures = 0;

function check(name: string, ok: boolean, detail: unknown = "") {
  if (!ok) failures += 1;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail === "" ? "" : `  (${JSON.stringify(detail)})`}`);
}

const times = <T>(count: number, work: (index: number) => Promise<T>) => Promise.all(Array.from({ length: count }, (_, index) => work(index)));
const yes = (answers: boolean[]) => answers.filter(Boolean).length;
const counted = async (key: string) => (await db.orm.public.RateLimit.where({ key }).all()).reduce((sum, row) => sum + row.count, 0);

async function counting() {
  const subject = `check_${run}_race`;
  const answers = await times(50, () => take(db, "prompts", subject, { max: 10 }));
  check("50 requests at once on a limit of 10 let exactly 10 through", yes(answers) === 10 && (await counted(`prompts:${subject}`)) === 10, yes(answers));
  check("someone else isn't affected", await take(db, "prompts", `${subject}_other`, { max: 10 }));
  check("another rule for the same person isn't affected", await take(db, "uploads", subject, { max: 10 }));

  const big = `check_${run}_big`;
  check("a first request above the limit is refused and not counted", !(await take(db, "free-own", big, { cost: 11 })) && (await counted(`free-own:${big}`)) === 0);
  check("a request that doesn't fit is refused, and a smaller one that fits isn't",
    (await take(db, "free-own", big, { cost: 8 })) && !(await take(db, "free-own", big, { cost: 4 })) && (await take(db, "free-own", big, { cost: 2 })));
  check("a limit of 0 refuses everything", !(await take(db, "free-all", `check_${run}_zero`, { max: 0 })));

  const old = `check_${run}_old`;
  await db.execute(
    db.raw.sql`INSERT INTO "RateLimit" ("key", "windowStart", "count")
      VALUES (${`prompts:${old}`}, to_timestamp(floor(extract(epoch FROM now()) / 3600) * 3600) - interval '1 hour', 40)`.affectedCount().build(),
  );
  check("a full window doesn't count in the next one", await take(db, "prompts", old));

  const undo = new Error("undo");
  const undone = `check_${run}_undone`;
  await db.transaction(async (tx) => {
    await take(tx, "prompts", undone);
    throw undo;
  }).catch((error: unknown) => {
    if (error !== undo) throw error;
  });
  check("a rolled back transaction gives its count back", (await counted(`prompts:${undone}`)) === 0);
}

async function main() {
  try {
    const parts = await Promise.allSettled([counting()]);
    for (const part of parts) if (part.status === "rejected") check("a part stopped early", false, String(part.reason));
  } finally {
    await db.execute(db.raw.sql`DELETE FROM "RateLimit" WHERE "key" LIKE ${`%${run}%`}`.affectedCount().build());
    await db.close();
  }
  console.log(failures === 0 ? "\nAll checks passed." : `\n${failures} check(s) failed.`);
  if (failures > 0) process.exitCode = 1;
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "The check stopped on an unknown error.");
  process.exitCode = 1;
});
