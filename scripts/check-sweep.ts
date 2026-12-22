// Proves a job whose server died is finished or refunded, once, whoever notices, and that
// the sweep deletes people's data and unused uploads only on proof.
//
//   npm run check:sweep
//
// Uses the real database with made-up users, and tiny pictures it uploads to the
// real Cloudinary account, and removes both. No AI, so it costs nothing.

import "dotenv/config";
import { randomUUID } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";
import { type Directory, goneOwners } from "@/lib/account/gone";
import { cloudinary, credentials, isNotFound, withTimeout } from "@/lib/cloudinary/client";
import { deleteImages, RESOURCE_TYPES } from "@/lib/cloudinary/delete";
import { generationIdOf, resultPublicId } from "@/lib/cloudinary/generate";
import { claimJob, overdueEverywhere, overdueIn } from "@/lib/data/generations";
import { ownerOf } from "@/lib/cloudinary/owner";
import { createChat } from "@/lib/data/studio";
import { forgetOldCounts } from "@/lib/data/rate-limits";
import { settleDue, settleJobs } from "@/lib/jobs/run";
import { deleteLatePictures, deleteUnused, emptyEach, settleEach, unusedUploads } from "@/lib/jobs/sweep";
import { settleWorkspace } from "@/lib/jobs/visit";
import { reasonOf } from "@/lib/log";
import { openWorkspace, type Workspace, type WorkspaceId } from "@/lib/workspace";
import { db } from "@/prisma/db";

const run = randomUUID().slice(0, 8);
const made: Workspace[] = [];
/** Pictures that may be left in Cloudinary. */
const pictures: string[] = [];
let failures = 0;

function check(name: string, ok: boolean, detail: unknown = "") {
  if (!ok) failures += 1;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail === "" ? "" : `  (${JSON.stringify(detail)})`}`);
}

function newUser(userId = `user_sweep_${made.length}_${run}`): Workspace {
  const user = openWorkspace({ userId });
  made.push(user);
  return user;
}

/** Charged jobs that nobody runs, as if the server died: claimed, and their deadline long gone. */
async function stuckJobs(user: Workspace, images: number, secondsLate: number): Promise<string[]> {
  const submitId = randomUUID();
  const photo = { publicId: `admuse/users/${user.userId}/products/${submitId}`, width: 10, height: 10, format: "png" };
  const chat = await createChat(user, { prompt: "Check", submitId, photo, images, allowance: { limit: 1_000, free: null } });
  if ("left" in chat) throw new Error("The made-up jobs didn't fit.");
  for (const id of chat.jobIds) {
    await claimJob(user.workspaceId, id);
    await makeLate(id, secondsLate);
  }
  return chat.jobIds;
}

const makeLate = (id: string, seconds: number) =>
  db.execute(db.raw.sql`UPDATE "Generation" SET "deadlineAt" = now() - ${seconds}::int * interval '1 second' WHERE "id" = ${id}::uuid`.affectedCount().build());

const PIXEL = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

/** A picture where Cloudinary's image model leaves its results: public, until a job claims it. */
async function addPicture(id: string, publicId = resultPublicId(id)) {
  pictures.push(publicId);
  await withTimeout(cloudinary.uploader.upload(PIXEL, { ...credentials(), public_id: publicId, type: "upload", overwrite: false }), 30_000);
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

/** Runs this and returns how often it asked Cloudinary about a late job and got no answer. */
async function looksDuring(work: () => Promise<unknown>): Promise<number> {
  const print = console.error;
  let looks = 0;
  console.error = (...args: unknown[]) => {
    if (String(args[0]).includes("couldn't be looked up")) looks += 1;
    else print(...args);
  };
  try {
    await withoutCloudinary(work);
  } finally {
    console.error = print;
  }
  return looks;
}

async function polls() {
  const user = newUser();
  const id = user.workspaceId;
  const [late] = (await stuckJobs(user, 1, 60)) as [string];
  // Windows start every 30 s, so don't begin just before one.
  const untilNext = 30_000 - (Date.now() % 30_000);
  if (untilNext < 8_000) await sleep(untilNext + 500);
  const looks = await looksDuring(() => Promise.all(Array.from({ length: 20 }, () => settleDue(id, [late]))));
  check("20 polls at once while Cloudinary is down ask it once", looks === 1 && (await job(late)).status === "running", looks);
  check("a visit in the same 30 s doesn't ask again", (await looksDuring(() => settleWorkspace(id))) === 0);
  await db.execute(db.raw.sql`UPDATE "RateLimit" SET "windowStart" = "windowStart" - interval '30 seconds' WHERE "key" = ${`settle:${late}`}`.affectedCount().build());
  await settleDue(id, [late]);
  check("the next window's poll settles it", (await job(late)).status === "failed" && (await used(id)) === 0);
}

async function oldCounts() {
  const add = (name: string, age: string) =>
    db.execute(db.raw.sql`INSERT INTO "RateLimit" ("key", "windowStart", "count") VALUES (${`check:${name}_${run}`}, now() - ${age}::interval, 1)`.affectedCount().build());
  await Promise.all([add("old", "49 hours"), add("new", "47 hours")]);
  const forgotten = await forgetOldCounts();
  const left = await Promise.all(["old", "new"].map((name) => db.orm.public.RateLimit.where({ key: `check:${name}_${run}` }).first()));
  check("the sweep forgets counters after 2 days, not before", forgotten >= 1 && left[0] === null && left[1] !== null);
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

/** A visit, the timer and an open chat's poll, all at once. */
async function oneRefund() {
  const user = newUser();
  const id = user.workspaceId;
  const before = await used(id);
  const [stuck] = (await stuckJobs(user, 1, 60)) as [string];
  check("the stuck job is charged", (await used(id)) === before + 1);
  const triggers = [() => settleWorkspace(id), () => settleEach([{ id: stuck, workspaceId: id }]), () => settleJobs(id, [stuck])];
  await Promise.all(Array.from({ length: 20 }, (_, n) => triggers[n % triggers.length]!()));
  const given = await refunds(id);
  check("20 settles at once from all three triggers refund it once", given.length === 1 && given[0]?.delta === -1 && (await used(id)) === before, { refunds: given.length, used: await used(id) });
}

const isPublic = (publicId: string) =>
  withTimeout(cloudinary.api.resource(publicId, { ...credentials(), resource_type: "image", type: "upload" })).then(
    () => true,
    (error: unknown) => {
      if (isNotFound(error)) return false;
      throw error;
    },
  );

async function latePictures() {
  const user = newUser();
  const [late, running, before] = (await stuckJobs(user, 3, 60)) as [string, string, string];
  await settleJobs(user.workspaceId, [late, before]);
  const stranger = randomUUID();
  const named = `check-${run}`;
  // As plan 19 found them: no code in the address.
  const old = `generations/${before}`;
  const all = [resultPublicId(late), old, resultPublicId(running), resultPublicId(stranger), `generations/${named}`];
  check("an address gives its id back, with and without a code", generationIdOf(all[0]!) === late && generationIdOf(old) === before && generationIdOf(all[4]!) === null);
  const secret = process.env.CLOUDINARY_API_SECRET;
  // Changed and put back without waiting, because other parts are running.
  process.env.CLOUDINARY_API_SECRET = "another";
  const elsewhere = resultPublicId(late);
  process.env.CLOUDINARY_API_SECRET = secret;
  check("the code depends on the secret", elsewhere !== all[0]);
  await Promise.all(all.map((publicId) => addPicture("", publicId)));
  const swept = await deleteLatePictures();
  const left = await Promise.all(all.map(isPublic));
  check("a picture that came after its job failed is deleted, also at an address from before the code", !left[0] && !left[1] && swept.deleted >= 2, swept);
  check("pictures of a running job, an unknown id and another name stay", left.slice(2).every(Boolean) && swept.unknown >= 2);
  check("the late picture's job stays failed and refunded", (await job(late)).status === "failed" && (await refunds(user.workspaceId)).length === 2);
}

/** Made up, but shaped like Clerk's, with this run's name at the end. */
const clerkId = (kind: "user" | "org") => `${kind}_${randomUUID().replaceAll("-", "").slice(0, 19)}${run}`;

/** Stands in for Clerk. listed: who its list names. alone: who it finds when asked for one. */
function directory(listed: string[], alone: string[] = listed): Directory & { asked: string[] } {
  const asked: string[] = [];
  const list = async (ids: string[] = []) => {
    asked.push(...ids);
    return { data: ids.filter((id) => listed.includes(id)).map((id) => ({ id })) };
  };
  const one = async (id: string) => {
    if (alone.includes(id)) return { id };
    throw Object.assign(new Error("not found"), { status: 404, errors: [{ code: "resource_not_found" }] });
  };
  return {
    asked,
    users: { getUserList: (params: { userId: string[] }) => list(params.userId), getUser: one },
    organizations: {
      getOrganizationList: (params: { organizationId: string[] }) => list(params.organizationId),
      getOrganization: (params: { organizationId: string }) => one(params.organizationId),
    },
  } as unknown as Directory & { asked: string[] };
}

const chatsOf = async (id: WorkspaceId) => (await db.orm.public.Chat.where({ workspaceId: id }).select("id").all()).length;

async function owners() {
  const person = newUser(clerkId("user"));
  const team = openWorkspace({ userId: person.userId, orgId: clerkId("org") });
  made.push(team);
  const stays = newUser(clerkId("user"));
  const fixture = newUser();
  const all = [person, team, stays, fixture].map(({ workspaceId }) => workspaceId);
  const photos: string[] = [];
  for (const user of [person, team, stays]) {
    // Failed long ago, so nothing can still arrive.
    const jobs = await stuckJobs(user, 1, 3_000);
    await settleJobs(user.workspaceId, jobs);
    const { publicId } = (await db.orm.public.Asset.where({ workspaceId: user.workspaceId }).select("publicId").first())!;
    await addUpload(publicId, "image", ownerOf(user.workspaceId).tag);
    photos.push(publicId);
  }

  const failing = (status: number, code: string) => async () => {
    throw Object.assign(new Error("Clerk said no"), { status, errors: [{ code }] });
  };
  const refuses = async (clerk: Directory) => goneOwners(clerk, all, 5).then(() => false, () => true);
  const normal = directory([stays.workspaceId]);
  const down = { ...normal, users: { ...normal.users, getUserList: failing(500, "internal") } } as unknown as Directory;
  check("gone: Clerk doesn't answer its list, so the part stops", await refuses(down));
  const half = { ...normal, users: { ...normal.users, getUser: failing(500, "internal") } } as unknown as Directory;
  check("gone: nor when it can't answer about one person", await refuses(half));
  const odd = { ...normal, users: { ...normal.users, getUser: failing(404, "something_else") } } as unknown as Directory;
  check("gone: a 404 that means something else isn't proof", await refuses(odd));
  check("gone: Clerk knows nobody, so nobody is gone", (await goneOwners(directory([]), all, 5)).length === 0);
  check("gone: left out of the list but found alone, so they stay", (await goneOwners(directory([stays.workspaceId], all), all, 5)).length === 0);
  check("gone: no more than asked for", (await goneOwners(normal, all, 1)).length === 1);
  const gone = await goneOwners(normal, all, 5);
  check("gone: a person and a team Clerk doesn't have are", gone.join() === [person.workspaceId, team.workspaceId].join());
  check("gone: Clerk is never asked about an id that isn't its own kind", !normal.asked.includes(fixture.workspaceId) && normal.asked.includes(person.workspaceId));
  const swept = await emptyEach(gone);
  const left = await Promise.all([chatsOf(person.workspaceId), chatsOf(team.workspaceId), chatsOf(stays.workspaceId), ...photos.map((id) => hasUpload(id, "image"))]);
  check("gone: their rows and images go, the other person's stay", swept.emptied === 2 && left.map(Number).join() === "0,0,1,0,0,1", left);
}

type ResourceType = (typeof RESOURCE_TYPES)[number];
/** Private files that may be left in Cloudinary. */
const uploads: { publicId: string; resourceType: ResourceType }[] = [];

async function addUpload(publicId: string, resourceType: ResourceType = "image", tags?: string): Promise<Date> {
  uploads.push({ publicId, resourceType });
  const { created_at } = await withTimeout(
    cloudinary.uploader.upload(PIXEL, { ...credentials(), resource_type: resourceType, public_id: publicId, type: "authenticated", overwrite: false, ...(tags && { tags }) }),
    30_000,
  );
  return new Date(created_at);
}

const hasUpload = (publicId: string, resourceType: ResourceType) =>
  withTimeout(cloudinary.api.resource(publicId, { ...credentials(), resource_type: resourceType, type: "authenticated" })).then(
    () => true,
    (error: unknown) => {
      if (isNotFound(error)) return false;
      throw error;
    },
  );

async function unused() {
  const user = newUser();
  await stuckJobs(user, 1, 5);
  const { publicId: used } = (await db.orm.public.Asset.where({ workspaceId: user.workspaceId }).select("publicId").first())!;
  const prefix = `${ownerOf(user.workspaceId).folder}/`;
  const [old, fresh] = [`${prefix}products/old`, `${prefix}products/new`];
  // The raw file has the name of the photo in use.
  await Promise.all([addUpload(used), addUpload(old), addUpload(used, "raw")]);
  await sleep(2_500);
  const before = await addUpload(fresh);
  const found = await unusedUploads({ prefix, before });
  check("unused: finds the old photo and the old raw file, not the new one or the one in a chat", found.map((f) => `${f.resourceType} ${f.publicId}`).join() === `image ${old},raw ${used}`, found);
  const deleted = await deleteUnused([...found, { publicId: used, resourceType: "image", createdAt: before }]);
  const left = await Promise.all([hasUpload(old, "image"), hasUpload(used, "raw"), hasUpload(fresh, "image"), hasUpload(used, "image")]);
  check("unused: they go, and one a chat started using meanwhile stays", deleted === 2 && left.map(Number).join() === "0,0,1,1", left);

  const strange = `${ownerOf(newUser().workspaceId).folder}/`;
  await addUpload(`${strange}products/one`);
  check("unused: when no upload at all is in a chat, nothing is listed", (await unusedUploads({ prefix: strange, before: new Date(Date.now() + 60_000) })).length === 0);
}

async function cleanUp() {
  await db.execute(
    db.raw.sql`DELETE FROM "RateLimit" WHERE "key" LIKE ${`%${run}`} OR "key" IN (SELECT 'settle:' || "id" FROM "Generation" WHERE "workspaceId" LIKE ${`%${run}`})`
      .affectedCount()
      .build(),
  );
  for (const { workspaceId } of made) {
    await db.execute(db.raw.sql`DELETE FROM "Workspace" WHERE "id" = ${workspaceId}`.affectedCount().build());
  }
  await Promise.all((["upload", "authenticated"] as const).map((type) => deleteImages(pictures, type)));
  await Promise.all(RESOURCE_TYPES.map((type) => deleteImages(uploads.filter((file) => file.resourceType === type).map((file) => file.publicId), "authenticated", type)));
  const left = await Promise.all(made.map(({ workspaceId }) => db.orm.public.Generation.where({ workspaceId }).all()));
  check("the script's rows are gone", left.flat().length === 0);
}

async function main() {
  try {
    const stopped = (error: unknown) => check("a part stopped early", false, reasonOf(error));
    await Promise.all([reading, oneRefund, latePictures, oldCounts, owners, unused].map((part) => part().catch(stopped)));
    // One at a time, because they make Cloudinary refuse every call for a moment.
    await oneJob().catch(stopped);
    await polls().catch(stopped);
  } finally {
    await cleanUp();
    await db.close();
  }
  console.log(failures === 0 ? "\nAll checks passed." : `\n${failures} check(s) failed.`);
  if (failures > 0) process.exitCode = 1;
}

main().catch((error: unknown) => {
  console.error(reasonOf(error));
  process.exitCode = 1;
});
