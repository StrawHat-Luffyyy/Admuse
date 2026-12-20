import type { db } from "@/prisma/db";

// Checks that the credit numbers add up, for npm run audit:credits. It reads
// every workspace and changes nothing: a mismatch is a bug, and fixing the
// number would hide it. It is one statement, so it sees one moment, and a charge
// in progress can't look like a mismatch.

/** The newest job without a charge was saved just before this, when billing (plan 11) went live. Never move it later. */
const BILLING_SINCE = "2026-12-20T09:29:00Z";

export type Finding = {
  /** overdue is a warning: the timer isn't running. The others are mismatches. */
  kind: "counter" | "no charge" | "no refund" | "wrong refund" | "wrong amount" | "overdue";
  workspaceId: string;
  /** The month of a counter, or the id of a job. */
  subject: string;
  detail: string;
};

/** Pass a transaction to audit what it has changed so far. */
export async function auditCredits(on: Pick<typeof db, "query" | "raw">): Promise<Finding[]> {
  const rows = await on.query(
    on.raw.sql`
      WITH ledger AS (
        SELECT "workspaceId", "periodStart", sum("delta")::int AS total FROM "CreditEntry" GROUP BY 1, 2
      ), job AS (
        SELECT g.*, charge."id" AS "chargeId", refund."id" AS "refundId"
        FROM "Generation" g
        LEFT JOIN "CreditEntry" charge ON charge."generationId" = g."id" AND charge."kind" = 'charge'
        LEFT JOIN "CreditEntry" refund ON refund."generationId" = g."id" AND refund."kind" = 'refund'
      )
      SELECT 'counter' AS "kind", "workspaceId", "periodStart"::text AS "subject",
          'the ledger says ' || COALESCE(ledger.total, 0) || ', the counter says ' || COALESCE(month."used"::text, 'nothing') AS "detail"
        FROM ledger FULL JOIN "UsagePeriod" month USING ("workspaceId", "periodStart")
        WHERE month."used" IS NULL OR month."used" <> COALESCE(ledger.total, 0)
      UNION ALL
      SELECT 'no charge', "workspaceId", "id"::text, "status"::text || ', saved ' || "createdAt"::text
        FROM job WHERE "chargeId" IS NULL AND "createdAt" >= ${BILLING_SINCE}::timestamptz
      UNION ALL
      SELECT 'no refund', "workspaceId", "id"::text, 'failed, but still charged'
        FROM job WHERE "status" = 'failed' AND "chargeId" IS NOT NULL AND "refundId" IS NULL
      UNION ALL
      SELECT 'wrong refund', "workspaceId", "id"::text, CASE WHEN "status" = 'failed' THEN 'refunded, but never charged' ELSE 'refunded, but ' || "status"::text END
        FROM job WHERE "refundId" IS NOT NULL AND ("status" <> 'failed' OR "chargeId" IS NULL)
      UNION ALL
      SELECT 'wrong amount', g."workspaceId", g."id"::text,
          entry."kind"::text || ' of ' || entry."delta" || ' in ' || entry."periodStart" || ', the job costs ' || g."cost" || ' in ' || g."periodStart"
        FROM "CreditEntry" entry JOIN "Generation" g ON g."id" = entry."generationId"
        WHERE entry."delta" <> CASE WHEN entry."kind" = 'charge' THEN g."cost" ELSE -g."cost" END
          OR entry."periodStart" <> g."periodStart" OR entry."workspaceId" <> g."workspaceId"
      UNION ALL
      SELECT 'overdue', "workspaceId", "id"::text, "status"::text || ', due ' || "deadlineAt"::text
        FROM "Generation" WHERE "status" IN ('queued', 'running') AND "deadlineAt" < now() - interval '1 day'
      ORDER BY 1, 2, 3`
      .returnsRow({ kind: "pg/text@1", workspaceId: "pg/text@1", subject: "pg/text@1", detail: "pg/text@1" })
      .build(),
  );
  return rows as Finding[];
}
