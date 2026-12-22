// Proves the rate limits hold when many requests come at once.
//
//   npm run check:limits
//
// Uses the real database with made-up users and removes their rows and counters.
// It never starts a generation, so it costs nothing.

import "dotenv/config";
import { randomUUID } from "node:crypto";
import { cloudinary } from "@/lib/cloudinary/client";
import { resultPublicId, startGeneration } from "@/lib/cloudinary/generate";
import { claimJob, completeJob, failJob, queueFill, retryJob } from "@/lib/data/generations";
import { take } from "@/lib/data/rate-limits";
import { createChat, sendMessage } from "@/lib/data/studio";
import { type Allowance, allowanceOf, type Entitlements } from "@/lib/entitlements";
import { freeImagesPerDay } from "@/lib/rate-limits";
import { openWorkspace, type Workspace } from "@/lib/workspace";
import { db } from "@/prisma/db";

const run = randomUUID().slice(0, 8);
const made: Workspace[] = [];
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
  const answers = await times(50, () => take("prompts", subject, { max: 10 }));
  check("50 requests at once on a limit of 10 let exactly 10 through", yes(answers) === 10 && (await counted(`prompts:${subject}`)) === 10, yes(answers));
  check("someone else isn't affected", await take("prompts", `${subject}_other`, { max: 10 }));
  check("another rule for the same person isn't affected", await take("uploads", subject, { max: 10 }));

  const big = `check_${run}_big`;
  check("a first request above the limit is refused and not counted", !(await take("free-own", big, { cost: 11 })) && (await counted(`free-own:${big}`)) === 0);
  check("a request that doesn't fit is refused, and a smaller one that fits isn't",
    (await take("free-own", big, { cost: 8 })) && !(await take("free-own", big, { cost: 4 })) && (await take("free-own", big, { cost: 2 })));
  check("a limit of 0 refuses everything", !(await take("free-all", `check_${run}_zero`, { max: 0 })));

  const old = `check_${run}_old`;
  await db.execute(
    db.raw.sql`INSERT INTO "RateLimit" ("key", "windowStart", "count")
      VALUES (${`prompts:${old}`}, to_timestamp(floor(extract(epoch FROM now()) / 3600) * 3600) - interval '1 hour', 40)`.affectedCount().build(),
  );
  check("a full window doesn't count in the next one", await take("prompts", old));

  const undo = new Error("undo");
  const undone = `check_${run}_undone`;
  await db.transaction(async (tx) => {
    await take("prompts", undone, { on: tx });
    throw undo;
  }).catch((error: unknown) => {
    if (error !== undo) throw error;
  });
  check("a rolled back transaction gives its count back", (await counted(`prompts:${undone}`)) === 0);
}

function newUser(): Workspace {
  const user = openWorkspace({ userId: `user_limits_${made.length}_${run}` });
  made.push(user);
  return user;
}

/** Free with its own pool, so the real one is never touched. The month always has room. */
const free = (pool: string, perDay: number): Allowance => ({ limit: 1_000, free: { pool: `check_${run}_${pool}`, perDay } });

/** A photo that isn't in Cloudinary, so nothing here could start even by mistake. */
function newChat(user: Workspace, images: number, allowance: Allowance, submitId: string = randomUUID()) {
  const photo = { publicId: `admuse/users/${user.userId}/products/${submitId}`, width: 10, height: 10, format: "png" };
  return createChat(user, { prompt: "Check", submitId, photo, images, allowance });
}

async function chatOf(user: Workspace, images: number, allowance: Allowance) {
  const chat = await newChat(user, images, allowance);
  if ("left" in chat) throw new Error("The first chat didn't fit.");
  return chat;
}

const jobs = (user: Workspace) => db.orm.public.Generation.where({ workspaceId: user.workspaceId }).all();
const charges = (user: Workspace) => db.orm.public.CreditEntry.where({ workspaceId: user.workspaceId, kind: "charge" }).all();
const chats = (user: Workspace) => db.orm.public.Chat.where({ workspaceId: user.workspaceId }).all();
const own = (user: Workspace) => counted(`free-own:${user.workspaceId}`);
const pool = (allowance: Allowance) => counted(`free-all:${allowance.free!.pool}`);
const isFull = (result: unknown) => typeof result === "object" && result !== null && "freeFull" in result;

/** Whether any part of a refused request was saved. */
async function trace(user: Workspace): Promise<number> {
  return (await jobs(user)).length + (await charges(user)).length + (await chats(user)).length + (await own(user));
}

/** The principle: the count, the job and the charge are saved together or not at all. */
async function sharedCap() {
  const five = free("five", 5);
  const users = Array.from({ length: 20 }, newUser);
  const results = await times(20, (index) => newChat(users[index]!, 1, five));
  const winners = users.filter((_, index) => !isFull(results[index]));
  const losers = users.filter((_, index) => isFull(results[index]));
  check("20 Free workspaces at once on 5 images a day: exactly 5 get one", winners.length === 5 && (await pool(five)) === 5, winners.length);
  const won = await Promise.all(winners.map(async (user) => [(await jobs(user)).length, (await charges(user)).length, await own(user)].join()));
  check("each of the 5 has one job, one charge and one count", won.every((counts) => counts === "1,1,1"));
  check("the other 15 left no chat, job, charge or count", (await Promise.all(losers.map(trace))).every((count) => count === 0));
  check("a paid workspace isn't stopped by it", "jobIds" in (await newChat(newUser(), 4, { limit: 1_000, free: null })));
  check("two images don't fit where one is left", isFull(await newChat(newUser(), 2, free("one", 1))));
}

async function ownCap() {
  const user = newUser();
  const allowance = free("own", 1_000);
  const { chatId, jobIds } = await chatOf(user, 2, allowance);
  const all = [...jobIds];
  for (let turn = 0; turn < 4; turn += 1) {
    const sent = await sendMessage(user, chatId, { action: "generate", prompt: "Check", submitId: randomUUID(), images: 2, allowance });
    if (typeof sent === "object" && "jobIds" in sent) all.push(...sent.jobIds);
  }
  await Promise.all(all.map((id) => failJob(user.workspaceId, id, "x")));
  const used = (await db.orm.public.UsagePeriod.where({ workspaceId: user.workspaceId }).all()).reduce((sum, period) => sum + period.used, 0);
  check("10 images were made, refused and refunded", all.length === 10 && used === 0, { images: all.length, used });
  const more = { action: "generate" as const, prompt: "Check", submitId: randomUUID(), images: 1, allowance };
  check("an 11th that day is refused, though the month is empty", isFull(await sendMessage(user, chatId, more)) && (await jobs(user)).length === 10);
  check("so is trying a refused one again", isFull(await retryJob(user.workspaceId, chatId, all[0]!, allowance)));
  await db.execute(db.raw.sql`DELETE FROM "Workspace" WHERE "id" = ${user.workspaceId}`.affectedCount().build());
  check("deleting the workspace doesn't reset its count", (await own(user)) === 10 && isFull(await newChat(user, 1, allowance)));
}

async function repeatsAndFills() {
  const user = newUser();
  const id = user.workspaceId;
  const allowance = free("repeat", 3);
  const submitId = randomUUID();
  const [one] = await times(3, () => newChat(user, 1, allowance, submitId));
  check("the same submit three times at once counts once", (await pool(allowance)) === 1 && (await jobs(user)).length === 1);
  if (!one || !("chatId" in one)) throw new Error("The first chat didn't fit.");
  const ad = (await jobs(user))[0]!.id;
  await claimJob(id, ad);
  await completeJob(id, ad, { publicId: resultPublicId(ad), width: 10, height: 10, format: "jpg" });
  check("16:9 is refused when the day is full", isFull(await queueFill(id, one.chatId, ad, "16:9", { limit: 1_000, free: { ...allowance.free!, perDay: 1 } })));
  check("and counts when it isn't", typeof (await queueFill(id, one.chatId, ad, "16:9", allowance)) === "object" && (await pool(allowance)) === 2);
}

/** Cloudinary's own ids are saved and used. The two calls to Cloudinary are stand-ins, so nothing is asked or started. */
async function savedIds() {
  const user = newUser();
  const id = user.workspaceId;
  const submitId = randomUUID();
  const photo = { publicId: `admuse/users/${user.userId}/products/${submitId}`, providerAssetId: "photo-id", width: 10, height: 10, format: "png" };
  const allowance = { limit: 1_000, free: null };
  const chat = await createChat(user, { prompt: "Check", submitId, photo, images: 1, allowance });
  if ("left" in chat) throw new Error("The first chat didn't fit.");
  const ad = chat.jobIds[0]!;
  const first = await claimJob(id, ad);
  await completeJob(id, ad, { publicId: resultPublicId(ad), providerAssetId: "ad-id", width: 10, height: 10, format: "jpg" });
  const sent = await sendMessage(user, chat.chatId, { action: "edit", prompt: "Check", submitId: randomUUID(), sourceId: ad, images: 1, allowance });
  const edit = typeof sent === "object" && "jobIds" in sent ? await claimJob(id, sent.jobIds[0]!) : null;
  check("a job gets the saved ids of its photo and its ad", first?.sourceProviderId === "photo-id" && edit?.sourceProviderId === "ad-id" && edit.productProviderId === "photo-id");

  const real = { resource: cloudinary.api.resource, fetch: globalThis.fetch };
  let lookups = 0;
  let asked = "";
  cloudinary.api.resource = (async () => {
    lookups += 1;
    return { asset_id: "looked-up" };
  }) as unknown as typeof cloudinary.api.resource;
  globalThis.fetch = async (_url, init) => {
    asked = (JSON.parse(String(init?.body)) as { reference_images: { asset_id: string }[] }).reference_images.map((image) => image.asset_id).join();
    return Response.json({ data: { task_id: "pretend" } });
  };
  try {
    await startGeneration({ generationId: ad, references: [{ publicId: "a", providerAssetId: "ad-id" }, { publicId: "b", providerAssetId: "photo-id" }], prompt: "x" });
    check("an ad from images with saved ids looks nothing up", lookups === 0 && asked === "ad-id,photo-id", { lookups, asked });
    await startGeneration({ generationId: ad, references: [{ publicId: "a", providerAssetId: null }], prompt: "x" });
    check("an older image without one is still looked up", lookups === 1 && asked === "looked-up", { lookups, asked });
  } finally {
    cloudinary.api.resource = real.resource;
    globalThis.fetch = real.fetch;
  }
}

function plans() {
  const of = (plan: Entitlements["plan"], generations: number) => allowanceOf({ plan, generations, variations: 2, hdDownload: false, historyDays: 30 });
  check("only Free has daily caps", of("free", 10).free?.pool === "all" && of("pro", 200).free === null && of("team", 600).free === null && of("unpaid-team", 0).limit === 0);
  const before = process.env.FREE_IMAGES_PER_DAY;
  const seen = ["", "7", "0", "lots"].map((value) => {
    process.env.FREE_IMAGES_PER_DAY = value;
    return freeImagesPerDay();
  });
  if (before === undefined) delete process.env.FREE_IMAGES_PER_DAY;
  else process.env.FREE_IMAGES_PER_DAY = before;
  check("FREE_IMAGES_PER_DAY sets the shared cap, and nonsense keeps the default", seen.join() === "50,7,0,50", seen);
}

async function main() {
  plans();
  try {
    const parts = await Promise.allSettled([counting(), sharedCap(), ownCap(), repeatsAndFills(), savedIds()]);
    for (const part of parts) if (part.status === "rejected") check("a part stopped early", false, String(part.reason));
  } finally {
    for (const { workspaceId } of made) {
      await db.execute(db.raw.sql`DELETE FROM "Workspace" WHERE "id" = ${workspaceId}`.affectedCount().build());
    }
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
