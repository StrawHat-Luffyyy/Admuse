// Proves the job queue is safe when things happen twice or at once.
//
//   npm run check:jobs
//
// Uses the real database with two made-up users and removes their rows. It
// never starts a generation, so it costs nothing.

import "dotenv/config";
import { randomUUID } from "node:crypto";
import { resultPublicId } from "@/lib/cloudinary/generate";
import { claimJob, completeJob, failJob, replyStatus, retryJob } from "@/lib/data/generations";
import { createChat, sendMessage } from "@/lib/data/studio";
import { runJobs, settleJobs } from "@/lib/jobs/run";
import { db } from "@/prisma/db";

const run = randomUUID().slice(0, 8);
const userA = `user_check_a_${run}`;
const userB = `user_check_b_${run}`;
let failures = 0;

function check(name: string, ok: boolean, detail: unknown = "") {
  if (!ok) failures += 1;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail === "" ? "" : `  (${JSON.stringify(detail)})`}`);
}

/** A product photo that isn't in Cloudinary, so any start is refused before it costs anything. */
function newChatInput() {
  const submitId = randomUUID();
  return { prompt: "Check", submitId, photo: { publicId: `admuse/users/${userA}/products/${submitId}`, width: 10, height: 10, format: "png" } };
}

const image = (id: string) => ({ publicId: resultPublicId(id), width: 10, height: 10, format: "jpg" });
const job = (id: string) => db.orm.public.Generation.where({ id }).first();
const makeOverdue = (id: string) =>
  db.execute(db.raw.sql`UPDATE "Generation" SET "deadlineAt" = now() - interval '1 minute' WHERE "id" = ${id}::uuid`.affectedCount().build());

async function replyOf(id: string): Promise<string> {
  return (await job(id))!.messageId!;
}

async function submits() {
  const input = newChatInput();
  const [one, two] = await Promise.all([createChat(userA, input), createChat(userA, input)]);
  check("the same new chat sent twice at once is one chat with two jobs", one.chatId === two.chatId && one.jobIds.length + two.jobIds.length === 2);

  const turn = { prompt: "Again", submitId: randomUUID() };
  const sends = await Promise.all([sendMessage(userA, one.chatId, turn), sendMessage(userA, one.chatId, turn)]);
  const jobs = sends.flatMap((send) => (typeof send === "string" ? [] : send.jobIds));
  const messages = await db.orm.public.Message.where({ chatId: one.chatId }).all();
  check("the same prompt sent twice at once is one turn with two jobs", jobs.length === 2 && messages.length === 4, { jobs: jobs.length, messages: messages.length });

  const different = await Promise.all([1, 2].map((n) => sendMessage(userA, one.chatId, { prompt: `Different ${n}`, submitId: randomUUID() })));
  check("two different prompts sent at once are both saved", different.every((send) => typeof send !== "string" && send.jobIds.length === 2));
  check("another user can't send to the chat", (await sendMessage(userB, one.chatId, { prompt: "x", submitId: randomUUID() })) === "missing");
}

async function races() {
  const { chatId, jobIds } = await createChat(userA, newChatInput());
  const [a, b] = jobIds as [string, string];
  const messageId = await replyOf(a);

  check("another user can't claim a job", (await claimJob(userB, a)) === null);
  const claims = await Promise.all([claimJob(userA, a), claimJob(userA, a), claimJob(userA, a)]);
  check("three claims at once, one wins", claims.filter(Boolean).length === 1);

  check("another user can't finish or fail a job", !(await completeJob(userB, a, image(a))) && !(await failJob(userB, a, "x")));
  const ends = await Promise.all([completeJob(userA, a, image(a)), failJob(userA, a, "x"), completeJob(userA, a, image(a))]);
  const assets = await db.orm.public.Asset.where({ generationId: a }).all();
  const ended = (await job(a))!.status;
  check("finishing and failing at once, one wins", ends.filter(Boolean).length === 1 && assets.length === (ended === "succeeded" ? 1 : 0), { ended, assets: assets.length });

  check("a queued job can't jump to done", !(await completeJob(userA, b, image(b))));
  check("a job that isn't failed can't be retried", (await retryJob(userA, chatId, b)) === "missing");
  await failJob(userA, b, "x");
  check("a failed job never becomes done", !(await completeJob(userA, b, image(b))));

  check("another user can't retry a job", (await retryJob(userB, chatId, b)) === "missing");
  const retries = await Promise.all([retryJob(userA, chatId, b), retryJob(userA, chatId, b), retryJob(userA, chatId, b)]);
  const queued = retries.filter((r) => typeof r === "object");
  const inSlot = await db.orm.public.Generation.where({ messageId, slot: 1 }).all();
  check("three retries at once make one new job", queued.length === 1 && inSlot.length === 2, { queued: queued.length, rows: inSlot.length });

  const status = await replyStatus(userA, chatId, messageId);
  check("the reply shows the retry, not the failure", status?.jobs.length === 2 && status.jobs.some((j) => j.id === queued[0]?.queued && j.status === "queued"));
  check("another user can't read the reply", (await replyStatus(userB, chatId, messageId)) === null);

  const second = (await createChat(userA, newChatInput())) as { chatId: string; jobIds: string[] };
  await claimJob(userA, second.jobIds[1]!);
  await completeJob(userA, second.jobIds[1]!, image(second.jobIds[1]!));
  const chat = await db.orm.public.Chat.where({ id: second.chatId }).first();
  const asset = await db.orm.public.Asset.where({ generationId: second.jobIds[1]! }).first();
  check("the first finished ad is selected", asset !== null && chat?.selectedAssetId === asset.id);
}

async function crashes() {
  const { chatId, jobIds } = await createChat(userA, newChatInput());
  const [neverStarted, abandoned] = jobIds as [string, string];
  const messageId = await replyOf(neverStarted);
  check("a job within its deadline isn't overdue", (await replyStatus(userA, chatId, messageId))?.overdue.length === 0);
  await claimJob(userA, abandoned);
  await Promise.all([makeOverdue(neverStarted), makeOverdue(abandoned)]);
  check("an overdue job can't be claimed", (await claimJob(userA, neverStarted)) === null);
  const overdue = (await replyStatus(userA, chatId, messageId))!.overdue;
  check("both abandoned jobs are seen as overdue", overdue.length === 2);
  await Promise.all([settleJobs(userA, overdue), settleJobs(userA, overdue)]);
  const after = await Promise.all([job(neverStarted), job(abandoned)]);
  check("settling them twice at once fails them with a reason", after.every((j) => j?.status === "failed" && j.error !== null), after.map((j) => j?.error));
}

async function refusals() {
  const { jobIds } = await createChat(userA, newChatInput());
  await runJobs(userA, jobIds);
  const after = await Promise.all(jobIds.map(job));
  check("a start Cloudinary can't accept fails with a plain reason", after.every((j) => j?.status === "failed" && j.providerTaskId === null), after.map((j) => j?.error));
}

async function main() {
  try {
    await db.execute(db.raw.sql`INSERT INTO "User" ("id") VALUES (${userB})`.affectedCount().build());
    // Independent chats, so the parts run side by side.
    const parts = await Promise.allSettled([submits(), races(), crashes(), refusals()]);
    for (const part of parts) if (part.status === "rejected") check("a part stopped early", false, String(part.reason));
  } finally {
    for (const user of [userA, userB]) {
      await db.execute(db.raw.sql`DELETE FROM "User" WHERE "id" = ${user}`.affectedCount().build());
    }
    const left = await db.orm.public.Generation.where({ userId: userA }).all();
    check("the script's rows are gone", left.length === 0);
    await db.close();
  }
  console.log(failures === 0 ? "\nAll checks passed." : `\n${failures} check(s) failed.`);
  if (failures > 0) process.exitCode = 1;
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "The check stopped on an unknown error.");
  process.exitCode = 1;
});
