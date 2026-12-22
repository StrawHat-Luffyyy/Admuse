// Proves the job queue is safe when things happen twice or at once.
//
//   npm run check:jobs
//
// Uses the real database with made-up users and teams and removes their rows. It
// never starts a generation, so it costs nothing.

import "dotenv/config";
import { randomUUID } from "node:crypto";
import { type AspectRatio, type FillRatio, FILLS } from "@/lib/aspect";
import { plainWords, thingToRemove } from "@/lib/actions/effect-text";
import { resultPublicId } from "@/lib/cloudinary/generate";
import * as generations from "@/lib/data/generations";
import { claimJob, completeJob, extraStatus, failJob, replyStatus, type TooMany } from "@/lib/data/generations";
import * as studio from "@/lib/data/studio";
import { saveHeadline, selectVariation } from "@/lib/data/studio";
import { runJobs, settleJobs } from "@/lib/jobs/run";
import { openWorkspace, type Workspace, type WorkspaceId } from "@/lib/workspace";
import { db } from "@/prisma/db";

const run = randomUUID().slice(0, 8);
const a = `user_check_a_${run}`;
const b = `user_check_b_${run}`;
const userA = openWorkspace({ userId: a });
const userB = openWorkspace({ userId: b });
// A and B share one team. Only B is in the other.
const team = `org_check_one_${run}`;
const teamA = openWorkspace({ userId: a, orgId: team });
const teamB = openWorkspace({ userId: b, orgId: team });
const otherTeamB = openWorkspace({ userId: b, orgId: `org_check_two_${run}` });
let failures = 0;

// The plan here always has room. scripts/check-credits.ts and check-limits.ts check the limits.
const allowance = { limit: 1_000, free: null };
const spend = { images: 2, allowance };

function fits<T>(result: T | TooMany): Exclude<T, TooMany> {
  if (typeof result === "object" && result !== null && "left" in result) throw new Error("The limit was reached in a check that isn't about limits.");
  return result as Exclude<T, TooMany>;
}
type NoSpend<T> = T extends unknown ? Omit<T, "images" | "allowance"> : never;
const createChat = async (user: Workspace, input: NoSpend<Parameters<typeof studio.createChat>[1]>) => fits(await studio.createChat(user, { ...input, ...spend }));
const sendMessage = async (user: Workspace, chatId: string, input: NoSpend<Parameters<typeof studio.sendMessage>[2]>) =>
  fits(await studio.sendMessage(user, chatId, { ...input, ...spend } as Parameters<typeof studio.sendMessage>[2]));
const retryJob = async (id: WorkspaceId, chatId: string, failedId: string) => fits(await generations.retryJob(id, chatId, failedId, allowance));
const queueFill = async (id: WorkspaceId, chatId: string, ad: string, ratio: FillRatio) => fits(await generations.queueFill(id, chatId, ad, ratio, allowance));
const queueUpscale = async (id: WorkspaceId, chatId: string, ad: string, ratio: AspectRatio) =>
  fits(await generations.queueUpscale(id, chatId, ad, ratio, { ...allowance, hdDownload: true }));

function report(name: string, ok: boolean, detail: unknown = "") {
  if (!ok) failures += 1;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail === "" ? "" : `  (${JSON.stringify(detail)})`}`);
}
const check = report;

/** A product photo that isn't in Cloudinary, so any start is refused before it costs anything. */
function newChatInput() {
  const submitId = randomUUID();
  return { prompt: "Check", submitId, photo: { publicId: `admuse/users/${a}/products/${submitId}`, width: 10, height: 10, format: "png" } };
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

  const turn = { action: "generate" as const, prompt: "Again", submitId: randomUUID() };
  const sends = await Promise.all([sendMessage(userA, one.chatId, turn), sendMessage(userA, one.chatId, turn)]);
  const jobs = sends.flatMap((send) => (typeof send === "string" ? [] : send.jobIds));
  const messages = await db.orm.public.Message.where({ chatId: one.chatId }).all();
  check("the same prompt sent twice at once is one turn with two jobs", jobs.length === 2 && messages.length === 4, { jobs: jobs.length, messages: messages.length });

  const different = await Promise.all([1, 2].map((n) => sendMessage(userA, one.chatId, { action: "generate", prompt: `Different ${n}`, submitId: randomUUID() })));
  check("two different prompts sent at once are both saved", different.every((send) => typeof send !== "string" && send.jobIds.length === 2));
  check("another user can't send to the chat", (await sendMessage(userB, one.chatId, { action: "generate", prompt: "x", submitId: randomUUID() })) === "missing");
}

async function races() {
  const { chatId, jobIds } = await createChat(userA, newChatInput());
  const [a, b] = jobIds as [string, string];
  const messageId = await replyOf(a);

  check("another user can't claim a job", (await claimJob(userB.workspaceId, a)) === null);
  const claims = await Promise.all([claimJob(userA.workspaceId, a), claimJob(userA.workspaceId, a), claimJob(userA.workspaceId, a)]);
  check("three claims at once, one wins", claims.filter(Boolean).length === 1);

  check("another user can't finish or fail a job", !(await completeJob(userB.workspaceId, a, image(a))) && !(await failJob(userB.workspaceId, a, "x")));
  const ends = await Promise.all([completeJob(userA.workspaceId, a, image(a)), failJob(userA.workspaceId, a, "x"), completeJob(userA.workspaceId, a, image(a))]);
  const assets = await db.orm.public.Asset.where({ generationId: a }).all();
  const ended = (await job(a))!.status;
  check("finishing and failing at once, one wins", ends.filter(Boolean).length === 1 && assets.length === (ended === "succeeded" ? 1 : 0), { ended, assets: assets.length });

  check("a queued job can't jump to done", !(await completeJob(userA.workspaceId, b, image(b))));
  check("a job that isn't failed can't be retried", (await retryJob(userA.workspaceId, chatId, b)) === "missing");
  await failJob(userA.workspaceId, b, "x");
  check("a failed job never becomes done", !(await completeJob(userA.workspaceId, b, image(b))));

  check("another user can't retry a job", (await retryJob(userB.workspaceId, chatId, b)) === "missing");
  const retries = await Promise.all([retryJob(userA.workspaceId, chatId, b), retryJob(userA.workspaceId, chatId, b), retryJob(userA.workspaceId, chatId, b)]);
  const queued = retries.filter((r) => typeof r === "object");
  const inSlot = await db.orm.public.Generation.where({ messageId, slot: 1 }).all();
  check("three retries at once make one new job", queued.length === 1 && inSlot.length === 2, { queued: queued.length, rows: inSlot.length });

  const status = await replyStatus(userA.workspaceId, chatId, messageId);
  check("the reply shows the retry, not the failure", status?.jobs.length === 2 && status.jobs.some((j) => j.id === queued[0]?.queued && j.status === "queued"));
  check("another user can't read the reply", (await replyStatus(userB.workspaceId, chatId, messageId)) === null);

  const second = (await createChat(userA, newChatInput())) as { chatId: string; jobIds: string[] };
  await claimJob(userA.workspaceId, second.jobIds[1]!);
  await completeJob(userA.workspaceId, second.jobIds[1]!, image(second.jobIds[1]!));
  const chat = await db.orm.public.Chat.where({ id: second.chatId }).first();
  const asset = await db.orm.public.Asset.where({ generationId: second.jobIds[1]! }).first();
  check("the first finished ad is selected", asset !== null && chat?.selectedAssetId === asset.id);
}

async function crashes() {
  const { chatId, jobIds } = await createChat(userA, newChatInput());
  const [neverStarted, abandoned] = jobIds as [string, string];
  const messageId = await replyOf(neverStarted);
  check("a job within its deadline isn't overdue", (await replyStatus(userA.workspaceId, chatId, messageId))?.overdue.length === 0);
  await claimJob(userA.workspaceId, abandoned);
  await Promise.all([makeOverdue(neverStarted), makeOverdue(abandoned)]);
  check("an overdue job can't be claimed", (await claimJob(userA.workspaceId, neverStarted)) === null);
  const overdue = (await replyStatus(userA.workspaceId, chatId, messageId))!.overdue;
  check("both abandoned jobs are seen as overdue", overdue.length === 2);
  await Promise.all([settleJobs(userA.workspaceId, overdue), settleJobs(userA.workspaceId, overdue)]);
  const after = await Promise.all([job(neverStarted), job(abandoned)]);
  check("settling them twice at once fails them with a reason", after.every((j) => j?.status === "failed" && j.error !== null), after.map((j) => j?.error));
}

async function refusals() {
  const { jobIds } = await createChat(userA, newChatInput());
  await runJobs(userA.workspaceId, jobIds);
  const after = await Promise.all(jobIds.map(job));
  check("a start Cloudinary can't accept fails with a plain reason", after.every((j) => j?.status === "failed" && j.providerTaskId === null), after.map((j) => j?.error));
}

type EditAction = "edit" | "background" | "remove";
const asset = (generationId: string) => db.orm.public.Asset.where({ generationId }).first();
const selected = async (chatId: string) => (await db.orm.public.Chat.where({ id: chatId }).first())!.selectedAssetId;

/** Saves an edit and returns its job id, or why it was refused. */
async function edit(chatId: string, sourceId: string, options: { user?: Workspace; action?: EditAction; submitId?: string } = {}) {
  const { user = userA, action = "edit", submitId = randomUUID() } = options;
  const saved = await sendMessage(user, chatId, { action, prompt: "Warmer light", submitId, sourceId });
  return typeof saved === "string" ? saved : saved.jobIds[0];
}

async function finish(id: string) {
  await claimJob(userA.workspaceId, id);
  await completeJob(userA.workspaceId, id, image(id));
  return (await asset(id))!;
}

async function chatWithAd() {
  const { chatId, jobIds } = await createChat(userA, newChatInput());
  return { chatId, unfinished: jobIds[1]!, original: await finish(jobIds[0]!) };
}

async function versions() {
  const { chatId, original } = await chatWithAd();
  const first = original.generationId!;
  // Two edits of the original at once, then an edit of an edit.
  const [a, b] = (await Promise.all([edit(chatId, first), edit(chatId, first, { action: "background" })])) as [string, string];
  const left = await finish(a);
  check("a finished edit is selected when its source still was", (await selected(chatId)) === left.id);
  const right = await finish(b);
  check("a second edit doesn't take over the selection", (await selected(chatId)) === left.id);
  const deep = await finish((await edit(chatId, a, { action: "remove" })) as string);
  check("two edits of one version are both its children", left.parentId === original.id && right.parentId === original.id);
  check("an edit of an edit links to that edit, in the same family", deep.parentId === left.id && [left, right, deep].every((v) => v.rootId === original.id));
  check("the original is unchanged", JSON.stringify(await asset(first)) === JSON.stringify(original));

  check("the user can go back to the original", (await selectVariation(userA.workspaceId, chatId, first)) && (await selected(chatId)) === original.id);
  const late = (await edit(chatId, first)) as string;
  await selectVariation(userA.workspaceId, chatId, b);
  const fromOld = await finish(late);
  check("a new edit of an old version starts from that version", fromOld.parentId === original.id);
  check("an edit that finishes after the user moved on leaves their choice", (await selected(chatId)) === right.id);
  const all = await db.orm.public.Asset.where({ chatId, kind: "variation" }).all();
  check("every version is kept", all.length === 5, all.length);
}

async function editGuards() {
  const [mine, other] = await Promise.all([chatWithAd(), chatWithAd()]);
  const source = mine.original.generationId!;
  const before = await db.orm.public.Message.where({ chatId: mine.chatId }).all();
  const refused = await Promise.all([
    edit(mine.chatId, source, { user: userB }),
    edit(mine.chatId, other.original.generationId!),
    edit(mine.chatId, mine.unfinished),
    edit(mine.chatId, randomUUID()),
    edit(mine.chatId, "not-an-id"),
  ]);
  const after = await db.orm.public.Message.where({ chatId: mine.chatId }).all();
  check("edits of someone else's, another chat's, an unfinished or an unknown ad are refused", refused.join() === "missing,no-source,no-source,no-source,no-source", refused);
  check("a refused edit saves nothing", after.length === before.length);

  const submitId = randomUUID();
  const sends = await Promise.all([edit(mine.chatId, source, { submitId }), edit(mine.chatId, source, { submitId })]);
  const ids = sends.filter((id) => id !== undefined);
  check("the same edit sent twice at once is one job", ids.length === 1);

  // The source isn't in Cloudinary, so both engines are refused before they cost anything.
  const background = (await edit(mine.chatId, source, { action: "background" })) as string;
  await runJobs(userA.workspaceId, [ids[0]!, background]);
  const failed = await Promise.all([job(ids[0]!), job(background)]);
  check("both engines fail a source Cloudinary can't read, with a reason", failed.every((j) => j?.status === "failed" && j.providerTaskId === null), failed.map((j) => j?.error));
  const retries = await Promise.all([retryJob(userA.workspaceId, mine.chatId, background), retryJob(userA.workspaceId, mine.chatId, background)]);
  const queued = retries.filter((r) => typeof r === "object");
  const again = await job(queued[0]!.queued);
  check("a retried edit keeps its action, source and text, once", queued.length === 1 && again?.action === "background" && again.sourceAssetId === mine.original.id && again.prompt === failed[1]!.prompt);
}

/** A fill is paid, so each ad gets one of each size, however often it is asked for. */
async function fills(ratio: FillRatio) {
  const check = (name: string, ok: boolean, detail?: unknown) => report(`${ratio}: ${name}`, ok, detail);
  const { chatId, original } = await chatWithAd();
  const ad = original.generationId!;
  const ask = () => queueFill(userA.workspaceId, chatId, ad, ratio);
  const queuedOf = (results: Awaited<ReturnType<typeof ask>>[]) => results.flatMap((r) => (typeof r === "object" ? [r.queued] : []));
  const fillsOfAd = () => db.orm.public.Generation.where({ sourceAssetId: original.id, action: FILLS[ratio] }).all();

  const outside = await Promise.all([queueFill(userB.workspaceId, chatId, ad, ratio), queueFill(userA.workspaceId, chatId, randomUUID(), ratio)]);
  check("a fill of someone else's or an unknown ad is refused", outside.join() === "missing,missing" && (await fillsOfAd()).length === 0, outside);

  const first = queuedOf(await Promise.all([ask(), ask(), ask()]));
  check("three fills asked for at once make one job", first.length === 1 && (await fillsOfAd()).length === 1);
  check("the owner can read a fill's status, another user can't", (await extraStatus(userA.workspaceId, chatId, first[0]!))?.jobs[0]?.status === "queued" && (await extraStatus(userB.workspaceId, chatId, first[0]!)) === null);
  check("an ad has no status here", (await extraStatus(userA.workspaceId, chatId, ad)) === null);

  // The ad isn't in Cloudinary, so the fill is refused before it costs anything.
  await runJobs(userA.workspaceId, first);
  const failed = await job(first[0]!);
  check("a fill Cloudinary can't read fails with a reason", failed?.status === "failed" && failed.error !== null, failed?.error);
  const second = queuedOf(await Promise.all([ask(), ask(), ask()]));
  check("a failed fill is tried again once", second.length === 1 && (await fillsOfAd()).length === 2);

  await makeOverdue(second[0]!);
  const overdue = (await extraStatus(userA.workspaceId, chatId, second[0]!))!.overdue;
  await settleJobs(userA.workspaceId, overdue);
  check("a fill whose server died is settled", overdue.length === 1 && (await job(second[0]!))?.status === "failed");

  const third = queuedOf([await ask()])[0]!;
  const filled = await finish(third);
  check("a finished fill is stored under its ad", filled.kind === FILLS[ratio] && filled.parentId === original.id && filled.rootId === original.id && filled.headline === null);
  check("it isn't selected", (await selected(chatId)) === original.id);
  check("it can't be selected, edited or given a headline", !(await selectVariation(userA.workspaceId, chatId, third)) && (await edit(chatId, third)) === "no-source" && !(await saveHeadline(userA.workspaceId, chatId, third, "x")));
  const again = await Promise.all([ask(), ask()]);
  check("asking again after it finished makes nothing", again.join() === "already,already" && (await fillsOfAd()).length === 3, again);
}

/** 16:9 and 9:16 are separate pictures: one ad gets both, each made and charged once, even when all are asked for at once. */
async function bothFills() {
  const { chatId, original } = await chatWithAd();
  const ad = original.generationId!;
  const ratios: FillRatio[] = ["16:9", "9:16", "16:9", "9:16", "16:9", "9:16"];
  const askAll = (id: WorkspaceId) => Promise.all(ratios.map((ratio) => queueFill(id, chatId, ad, ratio)));
  const jobsAndCharges = async () => {
    const jobs = (await db.orm.public.Generation.where({ sourceAssetId: original.id }).all()).filter((row) => row.action === "fill" || row.action === "fill_tall");
    const charges = await Promise.all(jobs.map(({ id }) => db.orm.public.CreditEntry.where({ generationId: id, kind: "charge" }).all()));
    return { actions: jobs.map((row) => row.action).sort().join(), charges: charges.flat().map((row) => row.delta).join() };
  };
  const twoOnce = { actions: "fill,fill_tall", charges: "1,1" };

  const outside = await askAll(userB.workspaceId);
  check("another workspace is refused both sizes", outside.every((r) => r === "missing") && (await jobsAndCharges()).actions === "", outside);
  const queued = (await askAll(userA.workspaceId)).flatMap((r) => (typeof r === "object" ? [r.queued] : []));
  const made = await jobsAndCharges();
  check("three 16:9 and three 9:16 asked for at once make two jobs and two charges", queued.length === 2 && JSON.stringify(made) === JSON.stringify(twoOnce), made);
  await Promise.all(queued.map(finish));
  const again = await askAll(userA.workspaceId);
  check("asking again after both finished makes nothing", again.every((r) => r === "already") && JSON.stringify(await jobsAndCharges()) === JSON.stringify(twoOnce));
}

/** An upscale is paid too: one for each picture, so one for the ad and one for each of its fills. */
async function upscales() {
  const { chatId, original } = await chatWithAd();
  const ad = original.generationId!;
  const ask = (ratio: AspectRatio, id = userA.workspaceId, of = ad) => queueUpscale(id, chatId, of, ratio);
  const queuedOf = (results: Awaited<ReturnType<typeof ask>>[]) => results.flatMap((r) => (typeof r === "object" ? [r.queued] : []));
  const upscalesOf = (assetId: string) => db.orm.public.Generation.where({ sourceAssetId: assetId, action: "upscale" }).all();

  const outside = await Promise.all([ask("1:1", userB.workspaceId), ask("1:1", userA.workspaceId, randomUUID()), ask("16:9"), ask("9:16")]);
  check("an upscale of someone else's ad, an unknown ad or a fill that isn't made is refused", outside.join() === "missing,missing,missing,missing" && (await upscalesOf(original.id)).length === 0, outside);
  check("a plan without HD can't upscale", (await generations.queueUpscale(userA.workspaceId, chatId, ad, "1:1", { ...allowance, hdDownload: false })) === "not included" && (await upscalesOf(original.id)).length === 0);

  const first = queuedOf(await Promise.all([ask("1:1"), ask("4:5"), ask("1:1")]));
  check("1:1 and 4:5 asked for at once share one upscale", first.length === 1 && (await upscalesOf(original.id)).length === 1);
  check("the owner can read its status, another user can't", (await extraStatus(userA.workspaceId, chatId, first[0]!))?.jobs[0]?.status === "queued" && (await extraStatus(userB.workspaceId, chatId, first[0]!)) === null);

  // The ad isn't in Cloudinary, so the upscale is refused before it costs anything.
  await runJobs(userA.workspaceId, first);
  const failed = await job(first[0]!);
  check("an upscale Cloudinary can't read fails with a reason", failed?.status === "failed" && failed.error !== null, failed?.error);
  const second = queuedOf(await Promise.all([ask("1:1"), ask("1:1"), ask("4:5")]));
  check("a failed upscale is tried again once", second.length === 1 && (await upscalesOf(original.id)).length === 2);
  const big = await finish(second[0]!);
  check("a finished upscale is stored under its ad", big.kind === "upscale" && big.parentId === original.id && big.rootId === original.id && big.headline === null);
  check("it isn't selected and can't be edited", (await selected(chatId)) === original.id && !(await selectVariation(userA.workspaceId, chatId, second[0]!)) && (await edit(chatId, second[0]!)) === "no-source");
  const again = await Promise.all([ask("1:1"), ask("4:5")]);
  check("asking again after it finished makes nothing", again.join() === "already,already" && (await upscalesOf(original.id)).length === 2, again);

  for (const ratio of ["16:9", "9:16"] as const) {
    const fill = await finish(((await queueFill(userA.workspaceId, chatId, ad, ratio)) as { queued: string }).queued);
    const asked = queuedOf(await Promise.all([ask(ratio), ask(ratio)]));
    const larger = await finish(asked[0]!);
    check(`the ${ratio} picture gets its own, once`, asked.length === 1 && larger.kind === "upscale" && larger.parentId === fill.id && larger.rootId === original.id && (await ask(ratio)) === "already");
  }
}

async function headlines() {
  const { chatId, original } = await chatWithAd();
  const ad = original.generationId!;
  check("another user can't set a headline", !(await saveHeadline(userB.workspaceId, chatId, ad, "Theirs")) && (await asset(ad))!.headline === null);
  check("the owner can", (await saveHeadline(userA.workspaceId, chatId, ad, "First")) && (await asset(ad))!.headline === "First");
  const version = await finish((await edit(chatId, ad)) as string);
  check("a new version starts with its source's headline", version.headline === "First");
  await saveHeadline(userA.workspaceId, chatId, version.generationId!, "Second");
  check("changing it leaves the older version alone", (await asset(ad))!.headline === "First" && (await asset(version.generationId!))!.headline === "Second");
  check("a headline can be removed", (await saveHeadline(userA.workspaceId, chatId, ad, null)) && (await asset(ad))!.headline === null);
}

/** A made the chat in the team. B is a teammate, and both also have other places open. */
async function teams() {
  const { chatId, jobIds } = await createChat(teamA, newChatInput());
  const [first, second] = jobIds as [string, string];
  await claimJob(teamA.workspaceId, first);
  await completeJob(teamA.workspaceId, first, image(first));
  const messageId = await replyOf(first);

  const submitId = randomUUID();
  const sent = await sendMessage(teamB, chatId, { action: "remove", prompt: "the cup", submitId, sourceId: first });
  check("a teammate can edit the team's ad", typeof sent !== "string" && sent.jobIds.length === 1);
  check("a teammate can select and read", (await selectVariation(teamB.workspaceId, chatId, first)) && (await replyStatus(teamB.workspaceId, chatId, messageId)) !== null);
  await failJob(teamA.workspaceId, second, "x");
  const prompts = await db.orm.public.Message.where({ chatId, role: "user" }).orderBy((m) => m.seq.asc()).all();
  check("each prompt keeps who sent it, and the team owns both", prompts.map((p) => p.senderId).join() === [a, b].join() && prompts.every((p) => p.workspaceId === team));

  for (const [place, outside] of [["A's personal workspace", userA], ["B's personal workspace", userB], ["B's other team", otherTeamB]] as const) {
    const id = outside.workspaceId;
    const tries = await Promise.all([
      sendMessage(outside, chatId, { action: "generate", prompt: "x", submitId: randomUUID() }),
      sendMessage(outside, chatId, { action: "generate", prompt: "x", submitId }),
      retryJob(id, chatId, second),
      selectVariation(id, chatId, first),
      replyStatus(id, chatId, messageId),
      claimJob(id, second),
    ]);
    check(`from ${place} the team's chat is missing`, tries.join() === "missing,missing,missing,false,,", tries);
  }
  check("a teammate can retry a failed ad", typeof (await retryJob(teamB.workspaceId, chatId, second)) === "object");

  const personal = await createChat(userA, newChatInput());
  check("a personal chat is missing from the team", (await sendMessage(teamA, personal.chatId, { action: "generate", prompt: "x", submitId: randomUUID() })) === "missing");

  const before = (await db.orm.public.Message.where({ chatId }).all()).length;
  const five = await Promise.allSettled([1, 2, 3, 4, 5].map((n) => sendMessage(n % 2 ? teamA : teamB, chatId, { action: "generate", prompt: `At once ${n}`, submitId: randomUUID() })));
  const after = (await db.orm.public.Message.where({ chatId }).all()).length;
  check("five teammates sending at once are all saved", five.every((s) => s.status === "fulfilled" && typeof s.value !== "string") && after === before + 10, { added: after - before });
}

function effectText() {
  const hostile = [
    "a beach/l_authenticated:admuse:users:x/fl_layer_apply",
    "sea;seed_1),e_blur:2000",
    "$(secret) %2Fl_x \\ | ! & = ? # @ < > \" ` { } [ ] * + ~ ^ . _\n\r\t\u0000\u202e",
    "a⁄b／c：d；e，f",
  ];
  check("effect text keeps no command characters", hostile.every((text) => /^[\p{L}\p{M}\p{N}' -]*$/u.test(plainWords(text))), hostile.map(plainWords));
  check("ordinary words survive", plainWords("a café, at dawn – très chic!") === "a café at dawn très chic");
  check("Remove sends the thing, not the command", thingToRemove("Please remove the cup.") === "the cup" && thingToRemove("erase") === "" && thingToRemove("the removed lid") === "the removed lid");
}

async function main() {
  effectText();
  try {
    await db.execute(db.raw.sql`INSERT INTO "Workspace" ("id") VALUES (${userB.workspaceId}), (${otherTeamB.workspaceId})`.affectedCount().build());
    // Independent chats, so the parts run side by side.
    const parts = await Promise.allSettled([submits(), races(), crashes(), refusals(), versions(), editGuards(), fills("16:9"), fills("9:16"), bothFills(), upscales(), headlines(), teams()]);
    for (const part of parts) if (part.status === "rejected") check("a part stopped early", false, String(part.reason));
  } finally {
    for (const { workspaceId } of [userA, userB, teamA, otherTeamB]) {
      await db.execute(db.raw.sql`DELETE FROM "Workspace" WHERE "id" = ${workspaceId}`.affectedCount().build());
    }
    const left = await Promise.all([userA, teamA].map(({ workspaceId }) => db.orm.public.Generation.where({ workspaceId }).all()));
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
