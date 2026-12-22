// Proves the database itself refuses what docs/data-model.md forbids.
//
//   npx tsx prisma/check-constraints.ts
//
// Everything runs in one transaction that is always rolled back, so it leaves
// no rows. Each case runs in a savepoint and must fail with the expected
// Postgres code: 23514 check, 23505 unique, 23503 foreign key.

import "dotenv/config";
import { randomUUID } from "node:crypto";
import { Client } from "pg";

type Case = { name: string; expect: "23514" | "23505" | "23503"; sql: string; params?: unknown[] };

const u1 = `user_check_${randomUUID().slice(0, 8)}`;
const u2 = `user_check_${randomUUID().slice(0, 8)}`;
const chat1 = randomUUID();
const chat2 = randomUUID();
const chat3 = randomUUID();
const product1 = randomUUID();
const product2 = randomUUID();
const message1 = randomUUID();
const job1 = randomUUID();
const variation1 = randomUUID();

const now = "2026-12-16T10:00:00Z";
const month = "2026-12-01";

const setup = [
  `INSERT INTO "Workspace" ("id") VALUES ('${u1}'), ('${u2}')`,
  `INSERT INTO "Chat" ("id", "workspaceId", "title") VALUES ('${chat1}', '${u1}', 'Mine'), ('${chat2}', '${u1}', 'Also mine'), ('${chat3}', '${u1}', 'No photo yet')`,
  `INSERT INTO "Asset" ("id", "chatId", "workspaceId", "kind", "publicId", "width", "height", "format")
     VALUES ('${product1}', '${chat1}', '${u1}', 'product', 'check/${product1}', 10, 10, 'png'),
            ('${product2}', '${chat2}', '${u1}', 'product', 'check/${product2}', 10, 10, 'png')`,
  `INSERT INTO "Message" ("id", "chatId", "workspaceId", "seq", "role", "text") VALUES ('${message1}', '${chat1}', '${u1}', 1, 'assistant', 'Hi')`,
  `INSERT INTO "Generation" ("id", "workspaceId", "chatId", "messageId", "slot", "action", "sourceAssetId", "cost", "periodStart", "status", "idempotencyKey", "deadlineAt")
     VALUES ('${job1}', '${u1}', '${chat1}', '${message1}', 0, 'generate', '${product1}', 1, '${month}', 'succeeded', 'check:${job1}', '${now}')`,
  `INSERT INTO "Asset" ("id", "chatId", "workspaceId", "kind", "parentId", "rootId", "generationId", "publicId", "width", "height", "format")
     VALUES ('${variation1}', '${chat1}', '${u1}', 'variation', '${product1}', '${variation1}', '${job1}', 'generations/${job1}', 10, 10, 'png')`,
  `INSERT INTO "CreditEntry" ("workspaceId", "periodStart", "delta", "kind", "generationId") VALUES ('${u1}', '${month}', 1, 'charge', '${job1}')`,
  `INSERT INTO "UsagePeriod" ("workspaceId", "periodStart", "used") VALUES ('${u1}', '${month}', 1)`,
];

function generation(extra: Partial<Record<string, string>>): string {
  const row: Record<string, string> = {
    id: `'${randomUUID()}'`,
    workspaceId: `'${u1}'`,
    chatId: `'${chat1}'`,
    messageId: `'${message1}'`,
    slot: "1",
    action: "'generate'",
    sourceAssetId: `'${product1}'`,
    cost: "1",
    periodStart: `'${month}'`,
    status: "'queued'",
    idempotencyKey: `'check:${randomUUID()}'`,
    deadlineAt: `'${now}'`,
    ...extra,
  };
  return `INSERT INTO "Generation" (${Object.keys(row).map((k) => `"${k}"`).join(", ")}) VALUES (${Object.values(row).join(", ")})`;
}

const fill = (status: string, action: "fill" | "fill_tall" = "fill") =>
  generation({ action: `'${action}'`, messageId: "NULL", sourceAssetId: `'${variation1}'`, status: `'${status}'` });

const cases: Case[] = [
  {
    name: "a message cannot claim another workspace's chat (composite FK)",
    expect: "23503",
    sql: `INSERT INTO "Message" ("chatId", "workspaceId", "seq", "role", "senderId", "text", "action") VALUES ('${chat1}', '${u2}', 2, 'user', '${u2}', 'x', 'generate')`,
  },
  {
    name: "an asset cannot claim another workspace's chat (composite FK)",
    expect: "23503",
    sql: `INSERT INTO "Asset" ("chatId", "workspaceId", "kind", "publicId", "width", "height", "format") VALUES ('${chat3}', '${u2}', 'product', 'check/x', 1, 1, 'png')`,
  },
  { name: "a chat title cannot be empty", expect: "23514", sql: `UPDATE "Chat" SET "title" = '' WHERE "id" = '${chat1}'` },
  { name: "a chat title is at most 60 characters", expect: "23514", sql: `UPDATE "Chat" SET "title" = repeat('a', 61) WHERE "id" = '${chat1}'` },
  {
    name: "a user prompt is at most 500 characters",
    expect: "23514",
    sql: `INSERT INTO "Message" ("chatId", "workspaceId", "seq", "role", "senderId", "text", "action") VALUES ('${chat1}', '${u1}', 2, 'user', '${u1}', repeat('a', 501), 'generate')`,
  },
  {
    name: "a user message needs an action",
    expect: "23514",
    sql: `INSERT INTO "Message" ("chatId", "workspaceId", "seq", "role", "senderId", "text") VALUES ('${chat1}', '${u1}', 2, 'user', '${u1}', 'x')`,
  },
  {
    name: "a user message needs a sender",
    expect: "23514",
    sql: `INSERT INTO "Message" ("chatId", "workspaceId", "seq", "role", "text", "action") VALUES ('${chat1}', '${u1}', 2, 'user', 'x', 'generate')`,
  },
  {
    name: "a reply has no sender",
    expect: "23514",
    sql: `UPDATE "Message" SET "senderId" = '${u1}' WHERE "id" = '${message1}'`,
  },
  {
    name: "an edit needs a source image",
    expect: "23514",
    sql: `INSERT INTO "Message" ("chatId", "workspaceId", "seq", "role", "senderId", "text", "action") VALUES ('${chat1}', '${u1}', 2, 'user', '${u1}', 'x', 'edit')`,
  },
  {
    name: "a generate prompt has no source image",
    expect: "23514",
    sql: `INSERT INTO "Message" ("chatId", "workspaceId", "seq", "role", "senderId", "text", "action", "sourceAssetId") VALUES ('${chat1}', '${u1}', 2, 'user', '${u1}', 'x', 'generate', '${variation1}')`,
  },
  {
    name: "message seq is unique per chat",
    expect: "23505",
    sql: `INSERT INTO "Message" ("chatId", "workspaceId", "seq", "role", "text") VALUES ('${chat1}', '${u1}', 1, 'assistant', 'x')`,
  },
  { name: "a role outside the enum is refused", expect: "23514", sql: `UPDATE "Message" SET "role" = 'system' WHERE "id" = '${message1}'` },
  {
    name: "a chat has one product photo",
    expect: "23505",
    sql: `INSERT INTO "Asset" ("chatId", "workspaceId", "kind", "publicId", "width", "height", "format") VALUES ('${chat1}', '${u1}', 'product', 'check/second', 1, 1, 'png')`,
  },
  {
    name: "a result image needs a parent, root and job",
    expect: "23514",
    sql: `INSERT INTO "Asset" ("chatId", "workspaceId", "kind", "publicId", "width", "height", "format") VALUES ('${chat1}', '${u1}', 'variation', 'check/orphan', 1, 1, 'png')`,
  },
  { name: "a headline is at most 80 characters", expect: "23514", sql: `UPDATE "Asset" SET "headline" = repeat('a', 81) WHERE "id" = '${variation1}'` },
  {
    name: "the selected image must belong to the same chat",
    expect: "23503",
    sql: `UPDATE "Chat" SET "selectedAssetId" = '${variation1}' WHERE "id" = '${chat2}'`,
  },
  { name: "a job costs more than 0", expect: "23514", sql: generation({ cost: "0" }) },
  { name: "a job's month starts on day 1", expect: "23514", sql: generation({ periodStart: "'2026-12-02'" }) },
  { name: "a prompt job needs a message", expect: "23514", sql: generation({ messageId: "NULL" }) },
  { name: "the idempotency key is unique", expect: "23505", sql: generation({ idempotencyKey: `'check:${job1}'` }) },
  { name: "one live 16:9 fill per image", expect: "23505", sql: `${fill("queued")}; ${fill("running")}` },
  { name: "one live 9:16 fill per image", expect: "23505", sql: `${fill("queued", "fill_tall")}; ${fill("running", "fill_tall")}` },
  { name: "a 9:16 fill has no message", expect: "23514", sql: generation({ action: "'fill_tall'", sourceAssetId: `'${variation1}'` }) },
  { name: "an action outside the enum is refused", expect: "23514", sql: generation({ action: "'fill_wide'" }) },
  {
    name: "a job is charged once",
    expect: "23505",
    sql: `INSERT INTO "CreditEntry" ("workspaceId", "periodStart", "delta", "kind", "generationId") VALUES ('${u1}', '${month}', 1, 'charge', '${job1}')`,
  },
  {
    name: "a grant needs a reason",
    expect: "23514",
    sql: `INSERT INTO "CreditEntry" ("workspaceId", "periodStart", "delta", "kind") VALUES ('${u1}', '${month}', -5, 'grant')`,
  },
  {
    name: "a grant has no job",
    expect: "23514",
    sql: `INSERT INTO "CreditEntry" ("workspaceId", "periodStart", "delta", "kind", "generationId", "reason") VALUES ('${u1}', '${month}', -5, 'grant', '${job1}', 'support')`,
  },
  {
    name: "a ledger entry moves credits",
    expect: "23514",
    sql: `INSERT INTO "CreditEntry" ("workspaceId", "periodStart", "delta", "kind", "reason") VALUES ('${u1}', '${month}', 0, 'adjustment', 'x')`,
  },
  { name: "usage never goes below 0", expect: "23514", sql: `UPDATE "UsagePeriod" SET "used" = -1 WHERE "workspaceId" = '${u1}'` },
  { name: "a rate limit counts at least one", expect: "23514", sql: `INSERT INTO "RateLimit" ("key", "windowStart", "count") VALUES ('check:${u1}', '${now}', 0)` },
  { name: "a rate limit has a key", expect: "23514", sql: `INSERT INTO "RateLimit" ("key", "windowStart", "count") VALUES ('', '${now}', 1)` },
];

async function main() {
  const client = new Client({ connectionString: process.env["DATABASE_URL"] });
  await client.connect();
  let failures = 0;

  try {
    await client.query("BEGIN");
    for (const statement of setup) await client.query(statement);

    for (const test of cases) {
      await client.query("SAVEPOINT test_case");
      let code = "no error";
      try {
        await client.query(test.sql);
      } catch (error) {
        code = (error as { code?: string }).code ?? "unknown";
      }
      await client.query("ROLLBACK TO SAVEPOINT test_case");
      const ok = code === test.expect;
      if (!ok) failures += 1;
      console.log(`${ok ? "PASS" : "FAIL"}  ${test.name}  (expected ${test.expect}, got ${code})`);
    }

    // A fill that failed does not block a new one.
    await client.query("SAVEPOINT retry_fill");
    await client.query(`${fill("failed")}; ${fill("queued")}`);
    await client.query("ROLLBACK TO SAVEPOINT retry_fill");
    console.log("PASS  a failed fill does not block a new one");

    // The two sizes are separate pictures, so one image can have both at once.
    await client.query("SAVEPOINT both_fills");
    await client.query(`${fill("queued")}; ${fill("queued", "fill_tall")}`);
    await client.query("ROLLBACK TO SAVEPOINT both_fills");
    console.log("PASS  one image can have a live 16:9 and a live 9:16 fill");

    // Deleting a chat (with a selected image) cascades, and the ledger stays.
    await client.query(`UPDATE "Chat" SET "selectedAssetId" = '${variation1}' WHERE "id" = '${chat1}'`);
    await client.query(`DELETE FROM "Chat" WHERE "id" = '${chat1}'`);
    const left = await client.query(
      `SELECT (SELECT count(*) FROM "Message" WHERE "chatId" = $1)::int AS messages,
              (SELECT count(*) FROM "Asset" WHERE "chatId" = $1)::int AS assets,
              (SELECT count(*) FROM "Generation" WHERE "chatId" = $1)::int AS jobs,
              (SELECT count(*) FROM "CreditEntry" WHERE "workspaceId" = $2 AND "generationId" IS NULL)::int AS ledger`,
      [chat1, u1],
    );
    const row = left.rows[0] as { messages: number; assets: number; jobs: number; ledger: number };
    const cascaded = row.messages === 0 && row.assets === 0 && row.jobs === 0 && row.ledger === 1;
    if (!cascaded) failures += 1;
    console.log(`${cascaded ? "PASS" : "FAIL"}  deleting a chat removes its rows and keeps the ledger entry  ${JSON.stringify(row)}`);
  } finally {
    await client.query("ROLLBACK");
    await client.end();
  }

  console.log(failures === 0 ? `\nAll ${cases.length + 3} checks passed.` : `\n${failures} check(s) failed.`);
  if (failures > 0) process.exitCode = 1;
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
