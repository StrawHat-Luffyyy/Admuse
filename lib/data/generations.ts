// The job queue: the Generation table. Every status change names the status it
// expects, so when two processes try the same change only one succeeds. Every
// function takes the open workspaceId and only touches that workspace's rows.
//
// Every job is charged in the transaction that saves it and refunded in the one
// that fails it. Nothing else changes UsagePeriod.used.

import { randomUUID } from "node:crypto";
import { ACTIONS, type ExtraAction, EXTRAS, isExtraAction, isPillAction, type JobAction, type PillAction } from "@/lib/actions";
import { type AspectRatio, type FillRatio, FILLS, isFillRatio } from "@/lib/aspect";
import { resultPublicId, type ResultImage } from "@/lib/cloudinary/generate";
import { isCloudinaryPublicId } from "@/lib/cloudinary/delivery";
import { take } from "@/lib/data/rate-limits";
import type { VariationStatus } from "@/lib/data/types";
import type { Allowance } from "@/lib/entitlements";
import type { WorkspaceId } from "@/lib/workspace";
import { db } from "@/prisma/db";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** How long a job may take, from being saved to being finished. */
export const DEADLINE_SECONDS = 120;
/** Only settle a job from outside once its own worker has had time to give up. */
const SETTLE_GRACE_SECONDS = 10;
/** How long past its deadline a job waits for Cloudinary to say whether its picture exists. */
export const NO_ANSWER_SECONDS = 3_600;

export function isUniqueViolation(error: unknown): boolean {
  return (error as { sqlState?: string } | null)?.sqlState === "23505";
}

/** The chat or workspace was deleted while something was being added to it. */
export function isParentGone(error: unknown): boolean {
  return (error as { sqlState?: string } | null)?.sqlState === "23503";
}

/** The month has no room for this. Thrown inside the transaction, so nothing of it is saved. */
export class OverLimit extends Error {}

/** The month has room, but Free has made enough images today. */
class FreeFull extends OverLimit {}

/** Why a job wasn't queued: the plan allows this many more this month, fewer than it needs. freeFull: none today, on Free. */
export type TooMany = { left: number; freeFull?: true };

export async function usedThisMonth(workspaceId: WorkspaceId): Promise<number> {
  const periodStart = `${new Date().toISOString().slice(0, 7)}-01`;
  const period = await db.orm.public.UsagePeriod.where({ workspaceId, periodStart }).select("used").first();
  return period?.used ?? 0;
}

export async function tooMany(error: OverLimit, workspaceId: WorkspaceId, { limit }: Allowance): Promise<TooMany> {
  if (error instanceof FreeFull) return { left: 0, freeFull: true };
  return { left: Math.max(0, limit - (await usedThisMonth(workspaceId))) };
}

type NewJob = {
  workspaceId: WorkspaceId;
  chatId: string;
  /** Null for a fill or an upscale, which add no message. */
  messageId: string | null;
  slot: number;
  action: JobAction;
  sourceAssetId: string;
  /** Null for a fill or an upscale, which have no words. */
  prompt: string | null;
  key: string;
};

function costOf(action: JobAction): number {
  return isExtraAction(action) ? EXTRAS[action] : ACTIONS[action].cost;
}

/** Times and the month come from the database's clock. Only queue() calls this, because a job must be charged. */
async function insertJob(tx: Tx, job: NewJob): Promise<string> {
  const id = randomUUID();
  await tx.execute(
    tx.raw.sql`INSERT INTO "Generation"
      ("id", "workspaceId", "chatId", "messageId", "slot", "action", "sourceAssetId", "prompt", "cost", "periodStart", "status", "idempotencyKey", "deadlineAt")
      VALUES (${id}::uuid, ${job.workspaceId}, ${job.chatId}::uuid, NULLIF(${job.messageId ?? ""}, '')::uuid, ${job.slot}::int, ${job.action}, ${job.sourceAssetId}::uuid, NULLIF(${job.prompt ?? ""}, ''), ${costOf(job.action)}::int,
        date_trunc('month', now() AT TIME ZONE 'UTC')::date, 'queued', ${job.key}, now() + ${DEADLINE_SECONDS}::int * interval '1 second')`
      .affectedCount()
      .build(),
  );
  return id;
}

/**
 * Saves jobs of one workspace and charges them, all or none. The jobs go in first:
 * a repeat breaks their unique key before it can be charged. The update adds only
 * while the month has room, and locks the month's row, so two requests can't both
 * take the last generation. Free's daily caps come last, because all of Free waits
 * for the shared one until this transaction ends.
 */
async function queue(tx: Tx, workspaceId: WorkspaceId, jobs: Omit<NewJob, "workspaceId">[], { limit, free }: Allowance): Promise<string[]> {
  const ids: string[] = [];
  for (const job of jobs) ids.push(await insertJob(tx, { ...job, workspaceId }));
  const [first] = ids;
  if (!first) throw new Error("There is nothing to queue.");
  const cost = jobs.reduce((sum, job) => sum + costOf(job.action), 0);

  await tx.execute(
    tx.raw.sql`INSERT INTO "UsagePeriod" ("workspaceId", "periodStart", "used")
      SELECT "workspaceId", "periodStart", 0 FROM "Generation" WHERE "id" = ${first}::uuid
      ON CONFLICT ("workspaceId", "periodStart") DO NOTHING`
      .affectedCount()
      .build(),
  );
  const { affectedRows } = await tx.execute(
    tx.raw.sql`UPDATE "UsagePeriod" SET "used" = "used" + ${cost}::int
      WHERE "workspaceId" = ${workspaceId} AND "periodStart" = (SELECT "periodStart" FROM "Generation" WHERE "id" = ${first}::uuid)
        AND "used" + ${cost}::int <= ${limit}::int`
      .affectedCount()
      .build(),
  );
  if (affectedRows !== 1) throw new OverLimit();
  for (const id of ids) {
    await tx.execute(
      tx.raw.sql`INSERT INTO "CreditEntry" ("workspaceId", "periodStart", "delta", "kind", "generationId")
        SELECT "workspaceId", "periodStart", "cost", 'charge', "id" FROM "Generation" WHERE "id" = ${id}::uuid`
        .affectedCount()
        .build(),
    );
  }
  if (free) {
    const fits = (await take("free-own", workspaceId, { cost, on: tx })) && (await take("free-all", free.pool, { cost, max: free.perDay, on: tx }));
    if (!fits) throw new FreeFull();
  }
  return ids;
}

function submitKey(submitId: string, slot: number): string {
  return `${submitId}:${slot}`;
}

/** What one prompt may spend. Both come from the plan, never straight from the browser. */
export type Spend = {
  /** Ads to make. Edits always make 1. */
  images: number;
  allowance: Allowance;
};

/** Saves and charges one queued job per image. Throws OverLimit, or the unique violation of a repeated submit. */
export async function queueJobs(
  tx: Tx,
  input: { workspaceId: WorkspaceId; chatId: string; messageId: string; action: PillAction; sourceAssetId: string; text: string; submitId: string } & Spend,
): Promise<string[]> {
  const { chatId, messageId, action, sourceAssetId } = input;
  const jobs = Array.from({ length: input.images }, (_, slot) => ({
    chatId,
    messageId,
    slot,
    action,
    sourceAssetId,
    prompt: ACTIONS[action].prompt(input.text, slot),
    key: submitKey(input.submitId, slot),
  }));
  return queue(tx, input.workspaceId, jobs, input.allowance);
}

/** Whether this submit was already saved to this chat. */
export async function wasSubmitted(workspaceId: WorkspaceId, chatId: string, submitId: string): Promise<boolean> {
  const job = await db.orm.public.Generation.where({ workspaceId, chatId, idempotencyKey: submitKey(submitId, 0) }).select("id").first();
  return job !== null;
}

export type ClaimedJob = {
  id: string;
  action: JobAction;
  /** Empty for a fill or an upscale. */
  prompt: string;
  /** The image to work from: the product photo for Generate, the chosen version otherwise. */
  sourcePublicId: string;
  sourceWidth: number;
  sourceHeight: number;
  productPublicId: string;
  /** Cloudinary's own ids for the two. Null on images from before plan 14. */
  sourceProviderId: string | null;
  productProviderId: string | null;
};

/** queued → running. Null when another process has the job, or it is too late to start. */
export async function claimJob(workspaceId: WorkspaceId, id: string): Promise<ClaimedJob | null> {
  return db.transaction(async (tx) => {
    const { affectedRows } = await tx.execute(
      tx.raw.sql`UPDATE "Generation" SET "status" = 'running', "startedAt" = now()
        WHERE "id" = ${id}::uuid AND "workspaceId" = ${workspaceId} AND "status" = 'queued' AND "deadlineAt" > now()`
        .affectedCount()
        .build(),
    );
    if (affectedRows !== 1) return null;
    const job = await tx.orm.public.Generation.where({ id, workspaceId }).select("chatId", "action", "prompt", "sourceAssetId").first();
    const source = job && (await tx.orm.public.Asset.where({ id: job.sourceAssetId, workspaceId }).select("publicId", "width", "height", "providerAssetId").first());
    const product = job && (await tx.orm.public.Asset.where({ chatId: job.chatId, workspaceId, kind: "product" }).select("publicId", "providerAssetId").first());
    if (!job || !source || !product) throw new Error("A queued job has no source or product photo.");
    const { action } = job;
    if (!isExtraAction(action) && !isPillAction(action)) throw new Error("Nothing runs this kind of job yet.");
    if (!isExtraAction(action) && !job.prompt) throw new Error("A queued job has no prompt.");
    return {
      id,
      action,
      prompt: job.prompt ?? "",
      sourcePublicId: source.publicId,
      sourceWidth: source.width,
      sourceHeight: source.height,
      productPublicId: product.publicId,
      sourceProviderId: source.providerAssetId,
      productProviderId: product.providerAssetId,
    };
  });
}

/** Remembers Cloudinary's task, for support. Finding the result doesn't need it. */
export async function saveTask(workspaceId: WorkspaceId, id: string, providerTaskId: string): Promise<void> {
  await db.execute(
    db.raw.sql`UPDATE "Generation" SET "providerTaskId" = ${providerTaskId} WHERE "id" = ${id}::uuid AND "workspaceId" = ${workspaceId}`
      .affectedCount()
      .build(),
  );
}

/**
 * running → succeeded, with its Asset. A version joins the family (root) of the
 * one it was made from, and an ad made from the product starts its own. It is
 * selected only while nothing is, or while its source still is, so a user who
 * moved on keeps their choice. (The product itself is never selected.) A version
 * starts with its source's headline. A fill or an upscale stays hidden under the
 * picture it was made from: it is never selected and is not a version.
 */
export async function completeJob(workspaceId: WorkspaceId, id: string, image: ResultImage): Promise<boolean> {
  if (image.publicId !== resultPublicId(id)) throw new Error("That image belongs to another job.");
  return db.transaction(async (tx) => {
    const { affectedRows } = await tx.execute(
      tx.raw.sql`UPDATE "Generation" SET "status" = 'succeeded', "finishedAt" = now()
        WHERE "id" = ${id}::uuid AND "workspaceId" = ${workspaceId} AND "status" = 'running'`
        .affectedCount()
        .build(),
    );
    if (affectedRows !== 1) return false;
    const job = await tx.orm.public.Generation.where({ id, workspaceId }).select("chatId", "action", "sourceAssetId").first();
    if (!job) throw new Error("The job disappeared while it was finishing.");

    const source = await tx.orm.public.Asset.where({ id: job.sourceAssetId, workspaceId }).select("rootId", "headline").first();
    if (!source) throw new Error("The job's source disappeared while it was finishing.");

    const extra = isExtraAction(job.action) ? job.action : null;
    const assetId = randomUUID();
    await tx.orm.public.Asset.create({
      id: assetId,
      chatId: job.chatId,
      workspaceId,
      kind: extra ?? "variation",
      parentId: job.sourceAssetId,
      rootId: source.rootId ?? assetId,
      generationId: id,
      headline: extra ? null : source.headline,
      ...image,
    });
    if (extra) return true;
    await tx.execute(
      tx.raw.sql`UPDATE "Chat" SET "selectedAssetId" = ${assetId}::uuid
        WHERE "id" = ${job.chatId}::uuid AND "workspaceId" = ${workspaceId}
          AND ("selectedAssetId" IS NULL OR "selectedAssetId" = ${job.sourceAssetId}::uuid)`
        .affectedCount()
        .build(),
    );
    return true;
  });
}

/**
 * queued or running → failed, with a reason the user can read, and its cost given
 * back to the month that paid. Only the call that changes the status refunds. A job
 * from before billing has no charge, so it gets nothing back. With pastDeadline,
 * only a job at least that many seconds past its deadline is failed, by the
 * database's clock.
 */
export async function failJob(workspaceId: WorkspaceId, id: string, reason: string, options: { pastDeadline?: number } = {}): Promise<boolean> {
  const { pastDeadline = null } = options;
  return db.transaction(async (tx) => {
    const failed = await tx.execute(
      tx.raw.sql`UPDATE "Generation" SET "status" = 'failed', "error" = ${reason}, "finishedAt" = now()
        WHERE "id" = ${id}::uuid AND "workspaceId" = ${workspaceId} AND "status" IN ('queued', 'running')
          AND (${pastDeadline === null} OR "deadlineAt" <= now() - ${pastDeadline ?? 0}::int * interval '1 second')`
        .affectedCount()
        .build(),
    );
    if (failed.affectedRows !== 1) return false;
    const refunded = await tx.execute(
      tx.raw.sql`INSERT INTO "CreditEntry" ("workspaceId", "periodStart", "delta", "kind", "generationId", "reason")
        SELECT "workspaceId", "periodStart", -"delta", 'refund', "generationId", ${reason.slice(0, 200)}
        FROM "CreditEntry" WHERE "generationId" = ${id}::uuid AND "workspaceId" = ${workspaceId} AND "kind" = 'charge'`
        .affectedCount()
        .build(),
    );
    if (refunded.affectedRows === 1) {
      await tx.execute(
        tx.raw.sql`UPDATE "UsagePeriod" SET "used" = "used" - job."cost"
          FROM "Generation" AS job
          WHERE job."id" = ${id}::uuid AND "UsagePeriod"."workspaceId" = job."workspaceId" AND "UsagePeriod"."periodStart" = job."periodStart"`
          .affectedCount()
          .build(),
      );
    }
    return true;
  });
}

/**
 * Queues a failed ad again, in the same place in its reply, and charges it: the
 * failure was refunded. The key comes from the failed job, so each failure can be
 * retried once: "already" is a repeat.
 */
export async function retryJob(workspaceId: WorkspaceId, chatId: string, failedId: string, allowance: Allowance): Promise<{ queued: string } | TooMany | "already" | "missing"> {
  const failed = await db.orm.public.Generation.where({ id: failedId, chatId, workspaceId, status: "failed" })
    .select("messageId", "slot", "action", "sourceAssetId", "prompt")
    .first();
  if (!failed?.messageId || !failed.prompt || !isPillAction(failed.action)) return "missing";
  const source = await db.orm.public.Asset.where({ id: failed.sourceAssetId, workspaceId }).select("publicId").first();
  // Seeded chats have sample images that Cloudinary doesn't hold.
  if (!source || !isCloudinaryPublicId(source.publicId)) return "missing";

  const { messageId, slot, action, sourceAssetId, prompt } = failed;
  try {
    const [queued] = await db.transaction((tx) =>
      queue(tx, workspaceId, [{ chatId, messageId, slot, action, sourceAssetId, prompt, key: `retry:${failedId}` }], allowance),
    );
    return { queued: queued! };
  } catch (error) {
    if (isUniqueViolation(error)) return "already";
    if (isParentGone(error)) return "missing";
    if (error instanceof OverLimit) return tooMany(error, workspaceId, allowance);
    throw error;
  }
}

/**
 * Queues the 16:9 or 9:16 fill of one finished ad. Each ad gets one of each, so asking again while
 * it runs or after it finished is "already". Only a failure can be tried again,
 * once each. "missing": no such ad of the caller's that Cloudinary holds.
 */
export async function queueFill(
  workspaceId: WorkspaceId,
  chatId: string,
  variationId: string,
  ratio: FillRatio,
  allowance: Allowance,
): Promise<{ queued: string } | TooMany | "already" | "missing"> {
  return queueExtra(FILLS[ratio], workspaceId, chatId, allowance, (tx) => findAd(tx, workspaceId, chatId, variationId));
}

/**
 * Queues the upscale of the picture that one size of a finished ad is cut from: the ad
 * itself, or its finished fill for 16:9 and 9:16. Each picture gets one, on the same terms as a
 * fill. "not included": the plan has no HD, so nothing is looked up or charged.
 */
export async function queueUpscale(
  workspaceId: WorkspaceId,
  chatId: string,
  variationId: string,
  ratio: AspectRatio,
  { hdDownload, ...allowance }: Allowance & { hdDownload: boolean },
): Promise<{ queued: string } | TooMany | "already" | "missing" | "not included"> {
  if (!hdDownload) return "not included";
  return queueExtra("upscale", workspaceId, chatId, allowance, async (tx) => {
    const ad = await findAd(tx, workspaceId, chatId, variationId);
    if (!ad || !isFillRatio(ratio)) return ad;
    return tx.orm.public.Asset.where({ chatId, workspaceId, kind: FILLS[ratio], parentId: ad.id }).select("id", "publicId").first();
  });
}

type SourceRow = { id: string; publicId: string } | null | undefined;

async function findAd(tx: Tx, workspaceId: WorkspaceId, chatId: string, variationId: string): Promise<SourceRow> {
  return tx.orm.public.Asset.where({ chatId, workspaceId, kind: "variation", generationId: variationId }).select("id", "publicId").first();
}

/** One paid job per picture and action. The unique index holds even when many ask at once. */
async function queueExtra(
  action: ExtraAction,
  workspaceId: WorkspaceId,
  chatId: string,
  allowance: Allowance,
  find: (tx: Tx) => Promise<SourceRow>,
): Promise<{ queued: string } | TooMany | "already" | "missing"> {
  try {
    return await db.transaction(async (tx) => {
      const source = await find(tx);
      if (!source || !isCloudinaryPublicId(source.publicId)) return "missing";
      const last = await tx.orm.public.Generation.where({ sourceAssetId: source.id, workspaceId, action })
        .select("id", "status")
        .orderBy((g) => g.createdAt.desc())
        .first();
      if (last && last.status !== "failed") return "already";
      const key = last ? `retry:${last.id}` : `${action}:${source.id}`;
      const [queued] = await queue(tx, workspaceId, [{ chatId, messageId: null, slot: 0, action, sourceAssetId: source.id, prompt: null, key }], allowance);
      return { queued: queued! };
    });
  } catch (error) {
    if (isUniqueViolation(error)) return "already";
    if (isParentGone(error)) return "missing";
    if (error instanceof OverLimit) return tooMany(error, workspaceId, allowance);
    throw error;
  }
}

export type JobStatus = { id: string; status: VariationStatus };

/**
 * The newest attempt in each place of a reply, and the jobs nobody finished in
 * time. Null when the reply isn't the caller's. Callers rendering on the server
 * must call connection() first; the status route already reads the request.
 */
export async function replyStatus(
  workspaceId: WorkspaceId,
  chatId: string,
  messageId: string,
): Promise<{ jobs: JobStatus[]; overdue: string[] } | null> {
  const message = await db.orm.public.Message.where({ id: messageId, chatId, workspaceId, role: "assistant" }).select("id").first();
  if (!message) return null;
  const rows = await db.orm.public.Generation.where({ messageId, workspaceId })
    .select("id", "slot", "status", "deadlineAt", "createdAt")
    .orderBy((g) => g.createdAt.asc())
    .all();
  const newest = new Map(rows.map((row) => [row.slot, row]));
  return { jobs: [...newest.values()].map(({ id, status }) => ({ id, status })), overdue: overdueOf(rows) };
}

/** The same answer for one fill or upscale, which has no reply to ask about. */
export async function extraStatus(workspaceId: WorkspaceId, chatId: string, jobId: string): Promise<{ jobs: JobStatus[]; overdue: string[] } | null> {
  const row = await db.orm.public.Generation.where({ id: jobId, chatId, workspaceId }).select("id", "action", "status", "deadlineAt").first();
  return row && isExtraAction(row.action) ? { jobs: [{ id: row.id, status: row.status }], overdue: overdueOf([row]) } : null;
}

function overdueOf(rows: { id: string; status: VariationStatus; deadlineAt: string }[]): string[] {
  const late = Date.now() - SETTLE_GRACE_SECONDS * 1_000;
  return rows
    .filter((row) => (row.status === "queued" || row.status === "running") && new Date(row.deadlineAt).getTime() < late)
    .map((row) => row.id);
}

/** A job to settle. The sweep reads every workspace, so each job names its own. */
export type OverdueJob = { id: string; workspaceId: WorkspaceId };

/** One workspace's overdue jobs, oldest first, also in chats its plan hides. Callers rendering must call connection() first. */
export async function overdueIn(workspaceId: WorkspaceId, limit: number): Promise<string[]> {
  const rows = await db.query(
    db.raw.sql`SELECT "id"::text AS "id" FROM "Generation"
      WHERE "workspaceId" = ${workspaceId} AND "status" IN ('queued', 'running') AND "deadlineAt" < now() - ${SETTLE_GRACE_SECONDS}::int * interval '1 second'
      ORDER BY "deadlineAt" LIMIT ${limit}::int`
      .returnsRow({ id: "pg/text@1" })
      .build(),
  );
  return rows.map((row) => row.id);
}

/** The overdue jobs of every workspace, oldest first. Only for the sweep, which has no user: it never returns these to anyone. */
export async function overdueEverywhere(limit: number): Promise<OverdueJob[]> {
  const rows = await db.query(
    db.raw.sql`SELECT "id"::text AS "id", "workspaceId" FROM "Generation"
      WHERE "status" IN ('queued', 'running') AND "deadlineAt" < now() - ${SETTLE_GRACE_SECONDS}::int * interval '1 second'
      ORDER BY "deadlineAt" LIMIT ${limit}::int`
      .returnsRow({ id: "pg/text@1", workspaceId: "pg/text@1" })
      .build(),
  );
  return rows.map((row) => ({ id: row.id, workspaceId: row.workspaceId as WorkspaceId }));
}

/** The status of each of these that is a job here, in any workspace. Only for the sweep. */
export async function statusesOf(ids: string[]): Promise<Map<string, VariationStatus>> {
  if (ids.length === 0) return new Map();
  const rows = await db.orm.public.Generation.where((g) => g.id.in(ids)).select("id", "status").all();
  return new Map(rows.map((row) => [row.id, row.status]));
}
