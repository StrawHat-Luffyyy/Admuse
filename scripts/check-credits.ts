// Proves nobody is overcharged, and nobody gets more than their plan allows.
//
//   npm run check:credits
//
// Uses the real database with made-up users and removes their rows. It never
// starts a generation, so it costs nothing.

import "dotenv/config";
import { randomUUID } from "node:crypto";
import { createCheckAuthorization } from "@clerk/shared/authorization";
import { resultPublicId } from "@/lib/cloudinary/generate";
import { auditCredits, type Finding } from "@/lib/data/audit";
import { claimJob, completeJob, failJob, queueFill, queueUpscale, retryJob } from "@/lib/data/generations";
import { createChat, sendMessage } from "@/lib/data/studio";
import { type Allowance, type Entitlements, entitlementsOf } from "@/lib/entitlements";
import { openWorkspace, type Workspace, type WorkspaceId } from "@/lib/workspace";
import { db } from "@/prisma/db";

const run = randomUUID().slice(0, 8);
const made: Workspace[] = [];
let failures = 0;

function check(name: string, ok: boolean, detail: unknown = "") {
  if (!ok) failures += 1;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail === "" ? "" : `  (${JSON.stringify(detail)})`}`);
}

function newUser(): Workspace {
  const user = openWorkspace({ userId: `user_credits_${made.length}_${run}` });
  made.push(user);
  return user;
}

/** Without Free's daily caps, which scripts/check-limits.ts checks. */
const upTo = (limit: number): Allowance => ({ limit, free: null });

/** A photo that isn't in Cloudinary, so nothing here could start even by mistake. */
function newChat(user: Workspace, { images, limit }: { images: number; limit: number }, submitId: string = randomUUID()) {
  const photo = { publicId: `admuse/users/${user.userId}/products/${submitId}`, width: 10, height: 10, format: "png" };
  return createChat(user, { prompt: "Check", submitId, photo, images, allowance: upTo(limit) });
}

/** A chat that must fit. */
async function chatOf(user: Workspace, images: number, limit: number) {
  const chat = await newChat(user, { images, limit });
  if ("left" in chat) throw new Error("The first chat didn't fit.");
  return chat;
}

const send = (user: Workspace, chatId: string, images: number, limit: number, submitId: string = randomUUID()) =>
  sendMessage(user, chatId, { action: "generate", prompt: "Check", submitId, images, allowance: upTo(limit) });

const periods = (id: WorkspaceId) => db.orm.public.UsagePeriod.where({ workspaceId: id }).all();
const entries = (id: WorkspaceId) => db.orm.public.CreditEntry.where({ workspaceId: id }).all();
const jobs = (id: WorkspaceId) => db.orm.public.Generation.where({ workspaceId: id }).all();
const used = async (id: WorkspaceId) => (await periods(id)).reduce((sum, period) => sum + period.used, 0);
const isLeft = (result: unknown, left: number) => typeof result === "object" && result !== null && "left" in result && result.left === left;

/** Clerk's own has(), given the plans a session token would carry. */
function plan(orgId: string | null, plans: string): Entitlements {
  const has = createCheckAuthorization({ userId: "user_x", orgId, orgRole: null, orgPermissions: null, factorVerificationAge: null, features: "", plans } as Parameters<typeof createCheckAuthorization>[0]);
  return entitlementsOf({ orgId, has });
}

function plans() {
  const brief = (e: Entitlements) => [e.plan, e.generations, e.variations, e.hdDownload, e.historyDays].join();
  check("Personal without a plan is Free", brief(plan(null, "u:free_user")) === "free,10,2,false,30");
  check("Personal with Pro is Pro", brief(plan(null, "u:pro")) === "pro,200,4,true,");
  check("a team without a plan can't generate", brief(plan("org_x", "o:free_org")) === "unpaid-team,0,2,false,30");
  check("a team with Team is Team", brief(plan("org_x", "o:team")) === "team,600,4,true,");
  check("personal Pro doesn't unlock an unpaid team", plan("org_x", "o:free_org,u:pro").generations === 0 && plan("org_x", "u:pro").generations === 0);
  check("a team plan doesn't unlock Personal", plan(null, "o:team").plan === "free");
  check("a token without plans gets the least", plan(null, "").plan === "free" && plan("org_x", "").generations === 0);
}

async function races() {
  const user = newUser();
  const id = user.workspaceId;
  const { chatId } = await chatOf(user, 1, 10);
  // New chats, because sends to one chat also race for their place in it.
  const results = await Promise.all(Array.from({ length: 20 }, () => newChat(user, { images: 1, limit: 10 })));
  const saved = results.filter((result) => !("left" in result)).length;
  check("20 at once against 9 left: 9 are saved", saved === 9 && (await used(id)) === 10, { saved, used: await used(id) });
  check("each saved job has one charge, and the refused left nothing", (await jobs(id)).length === 10 && (await entries(id)).length === 10);
  check("the refused hear that 0 are left", results.filter((result) => "left" in result).every((result) => isLeft(result, 0)));
  check("a full month refuses a prompt in an old chat too", isLeft(await send(user, chatId, 1, 10), 0));
  check("a bigger plan makes room", !isLeft(await send(user, chatId, 4, 200), 0) && (await used(id)) === 14);
  check("a smaller plan than what was used only blocks new work", isLeft(await send(user, chatId, 1, 10), 0) && (await used(id)) === 14);
}

async function allOrNothing() {
  const user = newUser();
  const { chatId } = await chatOf(user, 1, 4);
  const refused = await send(user, chatId, 4, 4);
  check("4 ads with 3 left: nothing is made or charged", isLeft(refused, 3) && (await used(user.workspaceId)) === 1 && (await jobs(user.workspaceId)).length === 1, refused);
  const messages = await db.orm.public.Message.where({ chatId }).all();
  check("and no message is left behind", messages.length === 2);
  const three = await send(user, chatId, 3, 4);
  check("3 instead fits", typeof three === "object" && "jobIds" in three && three.jobIds.length === 3 && (await used(user.workspaceId)) === 4);

  const unpaid = newUser();
  check("a limit of 0 makes nothing at all", isLeft(await newChat(unpaid, { images: 2, limit: 0 }), 0) && (await jobs(unpaid.workspaceId)).length === 0 && (await periods(unpaid.workspaceId)).length === 0);
}

async function repeats() {
  const user = newUser();
  const id = user.workspaceId;
  const submitId = randomUUID();
  const [one] = await Promise.all([1, 2, 3].map(() => newChat(user, { images: 2, limit: 10 }, submitId)));
  check("a new chat sent three times at once is charged once", (await used(id)) === 2 && (await entries(id)).length === 2);
  const { chatId } = one as { chatId: string };
  const again = randomUUID();
  await Promise.all([1, 2, 3].map(() => send(user, chatId, 2, 10, again)));
  check("a prompt sent three times at once is charged once", (await used(id)) === 4 && (await entries(id)).length === 4);
  const repeat = await send(user, chatId, 2, 4, again);
  check("a repeat in a full month is a repeat, not a refusal", typeof repeat === "object" && "jobIds" in repeat && repeat.jobIds.length === 0 && (await used(id)) === 4);
}

async function refunds() {
  const user = newUser();
  const id = user.workspaceId;
  const { chatId, jobIds } = await chatOf(user, 2, 10);
  const [bad, good] = jobIds as [string, string];
  const long = "x".repeat(300);
  const fails = await Promise.all([failJob(id, bad, long), failJob(id, bad, long), failJob(id, bad, long)]);
  const refund = (await entries(id)).filter((entry) => entry.kind === "refund");
  check("a job failed three times at once is refunded once", fails.filter(Boolean).length === 1 && refund.length === 1 && (await used(id)) === 1);
  check("the refund says why, cut to fit", refund[0]?.delta === -1 && refund[0].generationId === bad && refund[0].reason?.length === 200);

  await claimJob(id, good);
  const ends = await Promise.all([completeJob(id, good, { publicId: resultPublicId(good), width: 10, height: 10, format: "jpg" }), failJob(id, good, "x")]);
  const ended = (await db.orm.public.Generation.where({ id: good }).first())!.status;
  check("finishing and failing at once: charged only if it finished", ends.filter(Boolean).length === 1 && (await used(id)) === (ended === "succeeded" ? 1 : 0), ended);

  const before = await used(id);
  const retries = await Promise.all([1, 2, 3].map(() => retryJob(id, chatId, bad, upTo(10))));
  check("a retry pressed three times is charged once", retries.filter((r) => typeof r === "object" && "queued" in r).length <= 1 && (await used(id)) === before + retries.filter((r) => typeof r === "object").length, retries);
}

async function oldMonths() {
  const user = newUser();
  const id = user.workspaceId;
  const { jobIds } = await chatOf(user, 2, 10);
  const [late, unpaid] = jobIds as [string, string];
  // Move everything to January 2020, as if the month changed while the jobs ran.
  for (const table of ["CreditEntry", "Generation"] as const) {
    const sql = table === "CreditEntry"
      ? db.raw.sql`UPDATE "CreditEntry" SET "periodStart" = '2020-01-01' WHERE "workspaceId" = ${id}`
      : db.raw.sql`UPDATE "Generation" SET "periodStart" = '2020-01-01' WHERE "workspaceId" = ${id}`;
    await db.execute(sql.affectedCount().build());
  }
  await db.execute(db.raw.sql`UPDATE "UsagePeriod" SET "periodStart" = '2020-01-01' WHERE "workspaceId" = ${id}`.affectedCount().build());
  await chatOf(user, 2, 10);
  await failJob(id, late, "late");
  const byMonth = Object.fromEntries((await periods(id)).map((period) => [String(period.periodStart).slice(0, 4) === "2020" ? "old" : "now", period.used]));
  check("a refund goes to the month that paid", byMonth.old === 1 && byMonth.now === 2, byMonth);

  // A job from before billing has no charge.
  await db.execute(db.raw.sql`DELETE FROM "CreditEntry" WHERE "generationId" = ${unpaid}::uuid`.affectedCount().build());
  await db.execute(db.raw.sql`UPDATE "UsagePeriod" SET "used" = 0 WHERE "workspaceId" = ${id} AND "periodStart" = '2020-01-01'`.affectedCount().build());
  check("a job that was never charged fails without a refund", (await failJob(id, unpaid, "x")) && (await entries(id)).filter((entry) => entry.generationId === unpaid).length === 0);
}

async function fills() {
  const user = newUser();
  const id = user.workspaceId;
  const { chatId, jobIds } = await chatOf(user, 1, 2);
  const ad = jobIds[0]!;
  await claimJob(id, ad);
  // A public id only Cloudinary results have, so the ad can be extended.
  await completeJob(id, ad, { publicId: resultPublicId(ad), width: 10, height: 10, format: "jpg" });
  check("a fill in a full month is refused", isLeft(await queueFill(id, chatId, ad, "16:9", upTo(1)), 0) && (await used(id)) === 1);
  const asks = await Promise.all([1, 2, 3].map(() => queueFill(id, chatId, ad, "16:9", upTo(2))));
  check("a fill pressed three times is charged once", asks.filter((r) => typeof r === "object" && "queued" in r).length === 1 && (await used(id)) === 2, asks);

  const upscale = (limit: number, hdDownload = true) => queueUpscale(id, chatId, ad, "1:1", { ...upTo(limit), hdDownload });
  check("an upscale in a full month is refused", isLeft(await upscale(2), 0) && (await used(id)) === 2);
  check("without HD it is refused and not charged", (await upscale(9, false)) === "not included" && (await used(id)) === 2);
  const ups = await Promise.all([1, 2, 3].map(() => upscale(9)));
  const [job] = ups.flatMap((r) => (typeof r === "object" && "queued" in r ? [r.queued] : []));
  check("an upscale pressed three times is charged once", ups.filter((r) => r === "already").length === 2 && (await used(id)) === 3, ups);
  check("a failed upscale is refunded once", (await failJob(id, job!, "x")) && !(await failJob(id, job!, "x")) && (await used(id)) === 2);
}

/** The ledger explains every number, and no job was charged or refunded out of turn. */
async function audit() {
  for (const { workspaceId: id } of made) {
    const [ledger, months, all] = await Promise.all([entries(id), periods(id), jobs(id)]);
    const sums = months.every((month) => ledger.filter((entry) => String(entry.periodStart) === String(month.periodStart)).reduce((sum, entry) => sum + entry.delta, 0) === month.used);
    const inTurn = all.every((job) => {
      const of = (kind: string) => ledger.filter((entry) => entry.generationId === job.id && entry.kind === kind).length;
      return of("charge") === 0 ? of("refund") === 0 : of("charge") === 1 && of("refund") === (job.status === "failed" ? 1 : 0);
    });
    check(`the ledger adds up for ${id}`, sums && inTurn);
  }
}

/** npm run audit:credits has to notice each way the numbers can go wrong. Every damage is rolled back. */
async function auditNotices() {
  const user = newUser();
  const id = user.workspaceId;
  const { jobIds } = await chatOf(user, 2, 10);
  const [failed, running] = jobIds as [string, string];
  await failJob(id, failed, "x");
  const ours = (findings: Finding[]) => findings.filter((finding) => finding.workspaceId === id);
  check("the audit finds nothing wrong with a charge and a refund", ours(await auditCredits(db)).length === 0);

  const sql = db.raw.sql;
  const damages = [
    ["a counter that is too high", "counter", sql`UPDATE "UsagePeriod" SET "used" = "used" + 1 WHERE "workspaceId" = ${id}`],
    ["a ledger without a counter", "counter", sql`DELETE FROM "UsagePeriod" WHERE "workspaceId" = ${id}`],
    ["a counter without a ledger", "counter", sql`DELETE FROM "CreditEntry" WHERE "workspaceId" = ${id}`],
    ["a job nobody paid for", "no charge", sql`DELETE FROM "CreditEntry" WHERE "generationId" = ${running}::uuid`],
    ["a failed job without its refund", "no refund", sql`DELETE FROM "CreditEntry" WHERE "generationId" = ${failed}::uuid AND "kind" = 'refund'`],
    ["a refund without a charge", "wrong refund", sql`DELETE FROM "CreditEntry" WHERE "generationId" = ${failed}::uuid AND "kind" = 'charge'`],
    ["a refund for a job that didn't fail", "wrong refund", sql`UPDATE "Generation" SET "status" = 'succeeded' WHERE "id" = ${failed}::uuid`],
    ["a charge that isn't the job's cost", "wrong amount", sql`UPDATE "CreditEntry" SET "delta" = 5 WHERE "generationId" = ${running}::uuid`],
    ["a refund in another month", "wrong amount", sql`UPDATE "CreditEntry" SET "periodStart" = '2020-01-01' WHERE "generationId" = ${failed}::uuid AND "kind" = 'refund'`],
    ["a job stuck for more than a day", "overdue", sql`UPDATE "Generation" SET "deadlineAt" = now() - interval '25 hours' WHERE "id" = ${running}::uuid`],
  ] as const;
  for (const [name, kind, damage] of damages) {
    let found: Finding[] = [];
    const undo = new Error("undo");
    await db
      .transaction(async (tx) => {
        await tx.execute(damage.affectedCount().build());
        found = ours(await auditCredits(tx));
        throw undo;
      })
      .catch((error: unknown) => {
        if (error !== undo) throw error;
      });
    check(`the audit notices ${name}`, found.some((finding) => finding.kind === kind), found.map((finding) => finding.kind));
  }
  check("and every damage was undone", ours(await auditCredits(db)).length === 0);
}

async function main() {
  plans();
  try {
    const parts = await Promise.allSettled([races(), allOrNothing(), repeats(), refunds(), oldMonths(), fills(), auditNotices()]);
    for (const part of parts) if (part.status === "rejected") check("a part stopped early", false, String(part.reason));
    await audit();
  } finally {
    for (const { workspaceId } of made) {
      await db.execute(db.raw.sql`DELETE FROM "Workspace" WHERE "id" = ${workspaceId}`.affectedCount().build());
    }
    const left = await Promise.all(made.map(({ workspaceId }) => entries(workspaceId)));
    check("the script's rows are gone", left.flat().length === 0);
    await db.close();
  }
  console.log(failures === 0 ? "\nAll checks passed." : `\n${failures} check(s) failed.`);
  if (failures > 0) process.exitCode = 1;
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "The check stopped on an unknown error.");
  process.exitCode = 1;
});
