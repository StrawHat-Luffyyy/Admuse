// Proves a job whose server died is finished or refunded, once, whoever notices.
//
//   npm run check:sweep
//
// Uses the real database with made-up users, and tiny pictures it uploads to the
// real Cloudinary account, and removes both. No AI, so it costs nothing.

import "dotenv/config";
import { randomUUID } from "node:crypto";
import { cloudinary, credentials, withTimeout } from "@/lib/cloudinary/client";
import { resultPublicId } from "@/lib/cloudinary/generate";
import { claimJob, overdueEverywhere, overdueIn } from "@/lib/data/generations";
import { createChat } from "@/lib/data/studio";
import { settleJobs } from "@/lib/jobs/run";
import { openWorkspace, type Workspace, type WorkspaceId } from "@/lib/workspace";
import { db } from "@/prisma/db";

const run = randomUUID().slice(0, 8);
const made: Workspace[] = [];
/** Generation ids with a picture that may be left in Cloudinary. */
const pictures: string[] = [];
let failures = 0;

function check(name: string, ok: boolean, detail: unknown = "") {
  if (!ok) failures += 1;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail === "" ? "" : `  (${JSON.stringify(detail)})`}`);
}

function newUser(): Workspace {
  const user = openWorkspace({ userId: `user_sweep_${made.length}_${run}` });
  made.push(user);
  return user;
}

/** Charged jobs that nobody runs, as if the server died: claimed, and their deadline long gone. */
async function stuckJobs(user: Workspace, images: number, secondsLate: number): Promise<string[]> {
  const submitId = randomUUID();
  const photo = { publicId: `admuse/users/${user.userId}/products/${submitId}`, width: 10, height: 10, format: "png" };
  const chat = await createChat(user, { prompt: "Check", submitId, photo, images, limit: 1_000 });
  if ("left" in chat) throw new Error("The made-up jobs didn't fit.");
  for (const id of chat.jobIds) {
    await claimJob(user.workspaceId, id);
    await makeLate(id, secondsLate);
  }
  return chat.jobIds;
}

const makeLate = (id: string, seconds: number) =>
  db.execute(db.raw.sql`UPDATE "Generation" SET "deadlineAt" = now() - ${seconds}::int * interval '1 second' WHERE "id" = ${id}::uuid`.affectedCount().build());

/** A picture where Cloudinary's image model leaves its results: public, until a job claims it. */
async function addPicture(id: string) {
  pictures.push(id);
  const pixel = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
  await withTimeout(cloudinary.uploader.upload(pixel, { ...credentials(), public_id: resultPublicId(id), type: "upload", overwrite: false }), 30_000);
}

/** Runs this while Cloudinary refuses every call, which says nothing about a picture. */
async function withoutCloudinary<T>(work: () => Promise<T>): Promise<T> {
  const secret = process.env.CLOUDINARY_API_SECRET;
  process.env.CLOUDINARY_API_SECRET = "wrong";
  try {
    return await work();
  } finally {
    process.env.CLOUDINARY_API_SECRET = secret;
  }
}

const job = async (id: string) => (await db.orm.public.Generation.where({ id }).first())!;
const used = async (id: WorkspaceId) => (await db.orm.public.UsagePeriod.where({ workspaceId: id }).all()).reduce((sum, period) => sum + period.used, 0);
const refunds = (id: WorkspaceId) => db.orm.public.CreditEntry.where({ workspaceId: id, kind: "refund" }).all();

async function oneJob() {
  const user = newUser();
  const id = user.workspaceId;
  const [found, missing] = (await stuckJobs(user, 2, 60)) as [string, string];
  await addPicture(found);
  check("settling leaves nothing open when Cloudinary answers", (await settleJobs(id, [found, missing])) === 0);
  const asset = await db.orm.public.Asset.where({ generationId: found }).first();
  check("a job whose picture exists is finished and stays charged", (await job(found)).status === "succeeded" && asset?.publicId === resultPublicId(found));
  check("a job without a picture is failed with a reason, and refunded", (await job(missing)).error !== null && (await refunds(id)).length === 1 && (await used(id)) === 1);

  const [early, hour] = (await stuckJobs(user, 2, 3_500)) as [string, string];
  await makeLate(hour, 3_601);
  const open = await withoutCloudinary(() => settleJobs(id, [early, hour]));
  check("no answer within the hour: the job waits, still charged", open === 1 && (await job(early)).status === "running");
  check("no answer after an hour: failed and refunded", (await job(hour)).status === "failed" && (await refunds(id)).length === 2 && (await used(id)) === 2);
  check("the waiting job is settled once Cloudinary answers", (await settleJobs(id, [early])) === 0 && (await job(early)).status === "failed" && (await used(id)) === 1);
}

async function reading() {
  const [one, two] = [newUser(), newUser()];
  const [older, newer] = (await stuckJobs(one, 2, 60)) as [string, string];
  await makeLate(older, 120);
  const [other, recent] = (await stuckJobs(two, 2, 60)) as [string, string];
  await makeLate(recent, 5);
  check("a workspace reads only its own overdue jobs, oldest first", (await overdueIn(one.workspaceId, 10)).join() === [older, newer].join());
  check("and no more than it asked for", (await overdueIn(one.workspaceId, 1)).join() === older);
  check("a job within the 10 s its own worker gets isn't overdue", (await overdueIn(two.workspaceId, 10)).join() === other);
  const everywhere = (await overdueEverywhere(1_000)).filter((late) => late.workspaceId.endsWith(run));
  const owners = new Map(everywhere.map((late) => [late.id, late.workspaceId]));
  check("the sweep reads every workspace's, each with its owner", owners.get(older) === one.workspaceId && owners.get(other) === two.workspaceId && !owners.has(recent));
}

async function cleanUp() {
  for (const { workspaceId } of made) {
    await db.execute(db.raw.sql`DELETE FROM "Workspace" WHERE "id" = ${workspaceId}`.affectedCount().build());
  }
  for (const id of pictures) {
    for (const type of ["upload", "authenticated"]) {
      await withTimeout(cloudinary.uploader.destroy(resultPublicId(id), { ...credentials(), type, resource_type: "image", invalidate: true }));
    }
  }
  const left = await Promise.all(made.map(({ workspaceId }) => db.orm.public.Generation.where({ workspaceId }).all()));
  check("the script's rows are gone", left.flat().length === 0);
}

async function main() {
  try {
    // One after another, because one part makes Cloudinary refuse every call.
    for (const part of [reading, oneJob]) {
      await part().catch((error: unknown) => check("a part stopped early", false, error instanceof Error ? error.message : "unknown error"));
    }
  } finally {
    await cleanUp();
    await db.close();
  }
  console.log(failures === 0 ? "\nAll checks passed." : `\n${failures} check(s) failed.`);
  if (failures > 0) process.exitCode = 1;
}

main().catch((error: unknown) => {
  // Cloudinary's errors carry the request options, so print the message only.
  const message = error instanceof Error ? error.message : (error as { error?: { message?: string } } | null)?.error?.message;
  console.error(message ?? "The check stopped on an unknown error.");
  process.exitCode = 1;
});
