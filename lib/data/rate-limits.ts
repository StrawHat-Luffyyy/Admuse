import { RATE_LIMITS, type RateRule } from "@/lib/rate-limits";
import { db } from "@/prisma/db";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/**
 * Counts one request, or refuses it. False means the limit is reached, and then
 * nothing was counted. Checking and counting is one statement that locks the
 * counter's row, so many requests at once can't pass the limit together. Windows
 * are fixed and follow the database's clock. Given a transaction (on), the count
 * is undone with it.
 */
export async function take(
  rule: RateRule,
  subject: string,
  { cost = 1, max = RATE_LIMITS[rule].max, on = db }: { cost?: number; max?: number; on?: Pick<Tx, "execute" | "raw"> } = {},
): Promise<boolean> {
  // The first insert of a window has no count to compare with.
  if (cost > max) return false;
  const { seconds } = RATE_LIMITS[rule];
  const { affectedRows } = await on.execute(
    on.raw.sql`INSERT INTO "RateLimit" ("key", "windowStart", "count")
      VALUES (${`${rule}:${subject}`}, to_timestamp(floor(extract(epoch FROM now()) / ${seconds}::int) * ${seconds}::int), ${cost}::int)
      ON CONFLICT ("key", "windowStart") DO UPDATE SET "count" = "RateLimit"."count" + ${cost}::int
        WHERE "RateLimit"."count" + ${cost}::int <= ${max}::int`
      .affectedCount()
      .build(),
  );
  return affectedRows === 1;
}

/** Deletes counters whose window ended at least a day ago: the longest window is a day. Returns how many. */
export async function forgetOldCounts(): Promise<number> {
  const { affectedRows } = await db.execute(db.raw.sql`DELETE FROM "RateLimit" WHERE "windowStart" < now() - interval '2 days'`.affectedCount().build());
  return affectedRows;
}
