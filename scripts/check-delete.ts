// Proves that deleting removes everything it should and nothing else, and that a
// deletion that stopped halfway is finished by doing it again.
//
//   npm run check:delete
//
// Uses the real database, tiny pictures it uploads to the real Cloudinary account,
// and throwaway people and teams in Clerk's dev instance. Removes all of them. No
// AI, so it costs nothing.

import "dotenv/config";
import { randomUUID } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";
import { createClerkClient } from "@clerk/backend";
import { deletionSteps, type Step, TeamsChanged, teamsLeftBy } from "@/lib/account/delete";
import { goneOwners } from "@/lib/account/gone";
import { cloudinary, credentials, isNotFound, withTimeout } from "@/lib/cloudinary/client";
import { deleteImagesOf, deleteSavedImages } from "@/lib/cloudinary/delete";
import { resultPublicId } from "@/lib/cloudinary/generate";
import { ownerOf } from "@/lib/cloudinary/owner";
import { contentsOf, removeChat, removeWorkspace } from "@/lib/data/deletion";
import { completeJob, claimJob, failJob, queueFill } from "@/lib/data/generations";
import { createChat, sendMessage } from "@/lib/data/studio";
import { deleteChat, emptyWorkspace } from "@/lib/deletion";
import { emptyEach } from "@/lib/jobs/sweep";
import { openWorkspace, type Workspace, type WorkspaceId } from "@/lib/workspace";
import { db } from "@/prisma/db";

if (!process.env.CLERK_SECRET_KEY?.startsWith("sk_test_")) throw new Error("This makes and deletes people, so it only runs on Clerk's dev instance.");

const run = randomUUID().slice(0, 8);
const clerk = createClerkClient({ secretKey: process.env.CLERK_SECRET_KEY });
const workspaces = new Set<WorkspaceId>();
const pictures = new Set<string>();
const people = new Set<string>();
const teams = new Set<string>();
let failures = 0;

function check(name: string, ok: boolean, detail: unknown = "") {
  if (!ok) failures += 1;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail === "" ? "" : `  (${JSON.stringify(detail)})`}`);
}

function open(userId: string, orgId?: string): Workspace {
  const workspace = openWorkspace({ userId, orgId });
  workspaces.add(workspace.workspaceId);
  return workspace;
}

const PIXEL = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

async function picture(publicId: string, type: "authenticated" | "upload", tag?: string) {
  pictures.add(publicId);
  await withTimeout(cloudinary.uploader.upload(PIXEL, { ...credentials(), public_id: publicId, type, overwrite: false, ...(tag && { tags: tag }) }), 30_000);
}

async function exists(publicId: string): Promise<boolean> {
  const found = await Promise.all(
    ["authenticated", "upload"].map((type) =>
      withTimeout(cloudinary.api.resource(publicId, { ...credentials(), resource_type: "image", type })).then(
        () => true,
        (error: unknown) => {
          if (isNotFound(error)) return false;
          throw error;
        },
      ),
    ),
  );
  return found.includes(true);
}

const countOf = async (ids: string[]) => (await Promise.all(ids.map(exists))).filter(Boolean).length;

/** A chat with a private photo, one finished ad and one refused one. Returns its images. */
async function chatIn(workspace: Workspace, { finished = true } = {}) {
  const { workspaceId } = workspace;
  const submitId = randomUUID();
  const photo = { publicId: `${ownerOf(workspaceId).folder}/products/${submitId}`, width: 1, height: 1, format: "png" };
  const chat = await createChat(workspace, { prompt: "A check prompt", submitId, photo, images: 2, allowance: { limit: 1_000, free: null } });
  if ("left" in chat) throw new Error("The made-up chat didn't fit.");
  const [made, refused] = chat.jobIds as [string, string];
  const { tag } = ownerOf(workspaceId);
  await Promise.all([picture(photo.publicId, "authenticated", tag), picture(resultPublicId(made), "authenticated", tag)]);
  if (finished) {
    await claimJob(workspaceId, made);
    await completeJob(workspaceId, made, { publicId: resultPublicId(made), width: 1, height: 1, format: "png" });
    await failJob(workspaceId, refused, "Refused");
  }
  return { id: chat.chatId, made, refused, images: [photo.publicId, resultPublicId(made)] };
}

/** Gives a finished ad its 9:16 picture. Returns the image. */
async function extend({ workspaceId }: Workspace, chat: { id: string; made: string }): Promise<string> {
  const fill = await queueFill(workspaceId, chat.id, chat.made, "9:16", { limit: 1_000, free: null });
  if (typeof fill !== "object" || "left" in fill) throw new Error("The made-up 9:16 wasn't queued.");
  const publicId = resultPublicId(fill.queued);
  await picture(publicId, "authenticated", ownerOf(workspaceId).tag);
  await claimJob(workspaceId, fill.queued);
  await completeJob(workspaceId, fill.queued, { publicId, width: 1, height: 1, format: "png" });
  return publicId;
}

const chats = async (workspaceId: WorkspaceId) => (await db.orm.public.Chat.where({ workspaceId }).select("id").all()).length;
const ledger = async (workspaceId: WorkspaceId) => {
  const rows = await db.orm.public.CreditEntry.where({ workspaceId }).select("delta").all();
  return { rows: rows.length, sum: rows.reduce((sum, row) => sum + row.delta, 0) };
};

async function images() {
  const [mine, other] = [open(`user_del_img_${run}`), open(`user_del_img2_${run}`)];
  const { folder, tag } = ownerOf(mine.workspaceId);
  const [unused, privateResult, publicResult] = [`${folder}/products/unused`, resultPublicId(randomUUID()), resultPublicId(randomUUID())];
  const neighbor = `${ownerOf(other.workspaceId).folder}/products/kept`;
  await Promise.all([
    picture(unused, "authenticated", tag),
    picture(privateResult, "authenticated"),
    picture(publicResult, "upload"),
    picture(neighbor, "authenticated", ownerOf(other.workspaceId).tag),
  ]);
  await deleteSavedImages([privateResult, publicResult, "sample/perfume-ad"]);
  check("images: named ones go, private and public", (await countOf([privateResult, publicResult])) === 0);
  check("images: an upload no chat used is still there", await exists(unused));
  await deleteImagesOf(mine.workspaceId);
  check("images: it goes by its owner's tag, though it is private", !(await exists(unused)));
  check("images: another workspace's stays", await exists(neighbor));
  await Promise.all([deleteSavedImages([privateResult]), deleteImagesOf(mine.workspaceId)]);
  check("images: deleting again is fine", true);
}

async function chat() {
  const team = `org_del_${run}`;
  const starter = open(`user_del_a_${run}`, team);
  const member = open(`user_del_b_${run}`, team);
  const { workspaceId } = starter;
  const [one, two, kept] = [await chatIn(starter), await chatIn(starter), await chatIn(starter)];
  one.images.push(await extend(starter, one));
  check("chat: a member who didn't start it can't delete it", (await deleteChat(member, false, one.id)) === "not-allowed");
  check("chat: someone else's is missing", (await deleteChat(open(`user_del_c_${run}`), false, one.id)) === "missing");
  check("chat: nothing was deleted by those", (await chats(workspaceId)) === 3 && (await countOf(one.images)) === 3);

  const before = await ledger(workspaceId);
  check("chat: its starter can", (await deleteChat(starter, false, one.id)) === "done");
  check("chat: an admin can", (await deleteChat(member, true, two.id)) === "done");
  check("chat: their images are gone, the 9:16 too, and the other chat's stay", (await countOf([...one.images, ...two.images])) === 0 && (await countOf(kept.images)) === 2);
  const after = await ledger(workspaceId);
  check("chat: the ledger didn't change, so no credit came back", before.rows === after.rows && before.sum === after.sum, after);
  check("chat: deleting it again says missing", (await deleteChat(starter, false, one.id)) === "missing");
}

async function busy() {
  const user = open(`user_del_busy_${run}`);
  const { workspaceId } = user;
  const made = await chatIn(user, { finished: false });
  check("busy: a chat with an open job stays", (await deleteChat(user, false, made.id)) === "busy" && (await countOf(made.images)) === 2);
  // Both jobs run out of time: failed at the deadline, so a picture may still come.
  await db.execute(db.raw.sql`UPDATE "Generation" SET "status" = 'failed', "finishedAt" = now(), "deadlineAt" = now() - interval '1 minute' WHERE "workspaceId" = ${workspaceId}`.affectedCount().build());
  check("busy: so does one whose job just ran out of time", (await deleteChat(user, false, made.id)) === "busy");
  await db.execute(db.raw.sql`UPDATE "Generation" SET "deadlineAt" = now() - interval '11 minutes' WHERE "workspaceId" = ${workspaceId}`.affectedCount().build());
  await picture(resultPublicId(made.refused), "upload");
  check("busy: later it goes, with the picture that came late", (await deleteChat(user, false, made.id)) === "done" && (await countOf([...made.images, resultPublicId(made.refused)])) === 0);
}

/** A prompt sent while its chat or workspace is deleted is either saved whole or refused. */
async function race() {
  const results: string[] = [];
  let broken = 0;
  await Promise.all(
    Array.from({ length: 6 }, async (_, i) => {
      const user = open(`user_del_race${i}_${run}`);
      const made = await chatIn(user);
      const send = sendMessage(user, made.id, { action: "generate", prompt: "Another", submitId: randomUUID(), images: 1, allowance: { limit: 1_000, free: null } });
      const wipe = i % 2 === 0 ? deleteChat(user, false, made.id) : emptyWorkspace(user.workspaceId);
      const [sent, deleted] = await Promise.all([send, wipe]);
      const left = await chats(user.workspaceId);
      const saved = typeof sent === "object" && "chatId" in sent;
      results.push(`${saved ? "saved" : "refused"}/${deleted}`);
      if (saved ? deleted === "done" || left !== 1 : deleted !== "done" || left !== 0) broken += 1;
    }),
  );
  check("race: a prompt and a delete at once never both win", broken === 0, results);

  // Straight at the rows, where the two really meet: no pictures to delete first.
  const direct = await Promise.all(
    Array.from({ length: 12 }, async (_, i) => {
      const user = open(`user_del_direct${i}_${run}`);
      const { workspaceId } = user;
      const photo = { publicId: `admuse/users/${user.userId}/products/${randomUUID()}`, width: 1, height: 1, format: "png" };
      const chat = await createChat(user, { prompt: "Check", submitId: randomUUID(), photo, images: 1, allowance: { limit: 1_000, free: null } });
      if ("left" in chat) throw new Error("The made-up chat didn't fit.");
      await failJob(workspaceId, chat.jobIds[0]!, "Refused");
      const contents = await contentsOf({ workspaceId });
      const send = async () => {
        if (i < 6) await sleep(i * 25);
        return sendMessage(user, chat.chatId, { action: "generate", prompt: "Another", submitId: randomUUID(), images: 1, allowance: { limit: 1_000, free: null } });
      };
      const wipe = async () => {
        if (i >= 6) await sleep((i - 5) * 60);
        return i % 2 ? removeWorkspace(workspaceId, contents) : removeChat(workspaceId, chat.chatId, contents);
      };
      const [sent, removed] = await Promise.all([send(), wipe()]);
      return `${typeof sent === "object" ? "saved" : sent}/${removed}`;
    }),
  );
  check("race: on the rows too, either the prompt or the delete wins", direct.every((r) => r === "saved/busy" || r === "saved/changed" || r === "missing/done"), direct);

  const user = open(`user_del_twice_${run}`);
  const made = await chatIn(user);
  const twice = await Promise.all([deleteChat(user, false, made.id), deleteChat(user, false, made.id)]);
  check("race: deleting twice at once deletes once, without an error", twice.includes("done") && (await chats(user.workspaceId)) === 0, twice);
}

async function person(name: string): Promise<string> {
  const user = await clerk.users.createUser({
    firstName: name,
    emailAddress: [`admuse-delete-${name.toLowerCase()}-${run}+clerk_test@example.com`],
    password: `${randomUUID()}Aa1`,
  });
  people.add(user.id);
  return user.id;
}

const inClerk = (call: Promise<unknown>) =>
  call.then(
    () => true,
    (error: unknown) => {
      if ((error as { status?: number }).status === 404) return false;
      throw error;
    },
  );

async function account() {
  const [leaver, mate] = await Promise.all([person("Leaver"), person("Mate")]);
  const [solo, shared] = await Promise.all(
    ["Solo", "Shared"].map(async (name) => {
      const team = await clerk.organizations.createOrganization({ name: `${name} ${run}`, createdBy: leaver });
      teams.add(team.id);
      return team.id;
    }),
  ) as [string, string];
  await clerk.organizations.createOrganizationMembership({ organizationId: shared, userId: mate, role: "org:member" });
  const own = open(leaver);
  const [mine, alone, ours] = await Promise.all([chatIn(own), chatIn(open(leaver, solo)), chatIn(open(leaver, shared))]);

  const left = await teamsLeftBy(clerk, leaver);
  check("account: finds the team to delete and the one left without an admin", left.alone.map((t) => t.id).join() === solo && left.noAdmin.map((t) => t.id).join() === shared);

  const unwarned = await deletionSteps(clerk, leaver, []).next().then(() => null, (error: unknown) => error);
  check("account: a team the person wasn't told about is never deleted", unwarned instanceof TeamsChanged && (await chats(open(leaver, solo).workspaceId)) === 1);

  // Stop after each step, as if the next one failed, and start again from the top.
  for (const last of ["checked", "billing", "teams", "data"] satisfies Step[]) {
    for await (const step of deletionSteps(clerk, leaver, [solo])) if (step === last) break;
    check(`account: stopped after "${last}", the person can still sign in and try again`, await inClerk(clerk.users.getUser(leaver)));
  }
  check("account: the images and rows went before the Clerk account", (await countOf([...mine.images, ...alone.images])) === 0 && (await chats(own.workspaceId)) === 0);
  check("account: the team with nobody left is gone", !(await inClerk(clerk.organizations.getOrganization({ organizationId: solo }))));

  const finish = async () => {
    const steps: Step[] = [];
    for await (const step of deletionSteps(clerk, leaver, [solo])) steps.push(step);
    return steps;
  };
  const twice = await Promise.all([finish(), finish()]);
  check("account: two last tries at once both finish", twice.every((steps) => steps.at(-1) === "account"));
  check("account: the person is gone from Clerk", !(await inClerk(clerk.users.getUser(leaver))));

  const { workspaceId } = open(mate, shared);
  const prompt = await db.orm.public.Message.where({ workspaceId, chatId: ours.id, role: "user" }).select("senderId", "text").first();
  check("account: their chat stays with the team, prompt, images and all", prompt?.senderId === leaver && prompt.text === "A check prompt" && (await countOf(ours.images)) === 2);
  const { data: members } = await clerk.organizations.getOrganizationMembershipList({ organizationId: shared });
  check("account: Clerk let a team's only admin go, and the team still has its member", members.length === 1 && members[0]?.publicUserData?.userId === mate);
  const { deleteSelfEnabled } = await clerk.users.getUser(mate);
  check("account: Clerk's own Delete account button, which skips all this, is off", !deleteSelfEnabled);
}

/** Deleted straight in Clerk, as its dashboard does. Our code never hears of it. */
async function dashboard() {
  const [left, stays] = await Promise.all([person("Dashboard"), person("Stays")]);
  const [gone, kept] = [open(left), open(stays)];
  const [theirs, others] = await Promise.all([chatIn(gone), chatIn(kept)]);
  const unused = `${ownerOf(gone.workspaceId).folder}/products/unused`;
  await picture(unused, "authenticated", ownerOf(gone.workspaceId).tag);
  const both = [gone.workspaceId, kept.workspaceId];
  check("dashboard: nobody is gone while both have an account", (await goneOwners(clerk, both, 5)).length === 0);
  await clerk.users.deleteUser(left);
  const found = await goneOwners(clerk, both, 5);
  check("dashboard: the real Clerk says who is gone", found.join() === gone.workspaceId, found);
  const { emptied } = await emptyEach(found);
  check("dashboard: their chat and images go, and a photo no chat used", emptied === 1 && (await chats(gone.workspaceId)) === 0 && (await countOf([...theirs.images, unused])) === 0);
  check("dashboard: the other person keeps everything", (await chats(kept.workspaceId)) === 1 && (await countOf(others.images)) === 2);
}

/** Alone, because it makes every call to Cloudinary fail. */
async function cloudinaryDown() {
  const user = open(`user_del_down_${run}`);
  const made = await chatIn(user);
  const secret = process.env.CLOUDINARY_API_SECRET;
  process.env.CLOUDINARY_API_SECRET = "wrong";
  const failed = await deleteChat(user, false, made.id).then(() => false, () => true);
  process.env.CLOUDINARY_API_SECRET = secret;
  check("down: when Cloudinary refuses, the chat is still there", failed && (await chats(user.workspaceId)) === 1);
  check("down: trying again finishes it", (await deleteChat(user, false, made.id)) === "done" && (await countOf(made.images)) === 0);
}

async function cleanUp() {
  const quiet = (call: Promise<unknown>) => call.catch(() => undefined);
  await Promise.all([...workspaces].map((id) => db.execute(db.raw.sql`DELETE FROM "Workspace" WHERE "id" = ${id}`.affectedCount().build())));
  await Promise.all([...teams].map((id) => quiet(clerk.organizations.deleteOrganization(id))));
  await Promise.all([...people].map((id) => quiet(clerk.users.deleteUser(id))));
  const left = await Promise.all([...people].map((id) => inClerk(clerk.users.getUser(id))));
  check("the script's people are gone", !left.includes(true));
  // Last, because Cloudinary may be what stopped the checks.
  const gone = await deleteSavedImages([...pictures]).then(() => true, () => false);
  check("the script's pictures are gone", gone, gone ? undefined : [...pictures]);
}

function messageOf(error: unknown): string {
  // Cloudinary's errors carry the request options, so use the message only.
  const { message, error: inner } = (error ?? {}) as { message?: string; error?: { message?: string } };
  return message ?? inner?.message ?? "unknown error";
}

async function main() {
  const part = (work: () => Promise<void>) => work().catch((error: unknown) => check(`${work.name} stopped early`, false, messageOf(error)));
  try {
    await Promise.all([images, chat, busy, race, account, dashboard].map(part));
    await part(cloudinaryDown);
  } finally {
    await cleanUp();
    await db.close();
  }
  console.log(failures === 0 ? "\nAll checks passed." : `\n${failures} check(s) failed.`);
  if (failures > 0) process.exitCode = 1;
}

main().catch((error: unknown) => {
  console.error(messageOf(error));
  process.exitCode = 1;
});
