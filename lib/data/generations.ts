// The job queue: the Generation table. Every status change names the status it
// expects, so when two processes try the same change only one succeeds. Every
// function takes the open workspaceId and only touches that workspace's rows.

import { randomUUID } from "node:crypto";
import { ACTIONS, FILL_COST, isPillAction, type JobAction, type PillAction } from "@/lib/actions";
import { resultPublicId, type ResultImage } from "@/lib/cloudinary/generate";
import { isCloudinaryPublicId } from "@/lib/cloudinary/delivery";
import type { VariationStatus } from "@/lib/data/types";
import type { WorkspaceId } from "@/lib/workspace";
import { db } from "@/prisma/db";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** How long a job may take, from being saved to being finished. */
export const DEADLINE_SECONDS = 120;
/** Only settle a job from outside once its own worker has had time to give up. */
const SETTLE_GRACE_MS = 10_000;

export function isUniqueViolation(error: unknown): boolean {
  return (error as { sqlState?: string } | null)?.sqlState === "23505";
}

type NewJob = {
  workspaceId: WorkspaceId;
  chatId: string;
  /** Null for a fill, which adds no message. */
  messageId: string | null;
  slot: number;
  action: JobAction;
  sourceAssetId: string;
  /** Null for a fill, which has no words. */
  prompt: string | null;
  key: string;
};

/** Times and the month come from the database's clock. The cost is recorded but not charged until billing. */
async function insertJob(tx: Tx, job: NewJob): Promise<string> {
  const id = randomUUID();
  const cost = job.action === "fill" ? FILL_COST : ACTIONS[job.action].cost;
  await tx.execute(
    tx.raw.sql`INSERT INTO "Generation"
      ("id", "workspaceId", "chatId", "messageId", "slot", "action", "sourceAssetId", "prompt", "cost", "periodStart", "status", "idempotencyKey", "deadlineAt")
      VALUES (${id}::uuid, ${job.workspaceId}, ${job.chatId}::uuid, NULLIF(${job.messageId ?? ""}, '')::uuid, ${job.slot}::int, ${job.action}, ${job.sourceAssetId}::uuid, NULLIF(${job.prompt ?? ""}, ''), ${cost}::int,
        date_trunc('month', now() AT TIME ZONE 'UTC')::date, 'queued', ${job.key}, now() + ${DEADLINE_SECONDS}::int * interval '1 second')`
      .affectedCount()
      .build(),
  );
  return id;
}

function submitKey(submitId: string, slot: number): string {
  return `${submitId}:${slot}`;
}

/** Saves one queued job per image the action makes. A repeat of the same submit breaks the unique key. */
export async function queueJobs(
  tx: Tx,
  input: { workspaceId: WorkspaceId; chatId: string; messageId: string; action: PillAction; sourceAssetId: string; text: string; submitId: string },
): Promise<string[]> {
  const { images, prompt } = ACTIONS[input.action];
  const ids: string[] = [];
  for (let slot = 0; slot < images; slot += 1) {
    ids.push(
      await insertJob(tx, {
        workspaceId: input.workspaceId,
        chatId: input.chatId,
        messageId: input.messageId,
        slot,
        action: input.action,
        sourceAssetId: input.sourceAssetId,
        prompt: prompt(input.text, slot),
        key: submitKey(input.submitId, slot),
      }),
    );
  }
  return ids;
}

/** Whether this submit was already saved to this chat. */
export async function wasSubmitted(workspaceId: WorkspaceId, chatId: string, submitId: string): Promise<boolean> {
  const job = await db.orm.public.Generation.where({ workspaceId, chatId, idempotencyKey: submitKey(submitId, 0) }).select("id").first();
  return job !== null;
}

export type ClaimedJob = {
  id: string;
  action: JobAction;
  /** Empty for a fill. */
  prompt: string;
  /** The image to work from: the product photo for Generate, the chosen version otherwise. */
  sourcePublicId: string;
  sourceHeight: number;
  productPublicId: string;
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
    const source = job && (await tx.orm.public.Asset.where({ id: job.sourceAssetId, workspaceId }).select("publicId", "height").first());
    const product = job && (await tx.orm.public.Asset.where({ chatId: job.chatId, workspaceId, kind: "product" }).select("publicId").first());
    if (!job || !source || !product) throw new Error("A queued job has no source or product photo.");
    const { action } = job;
    if (action !== "fill" && !isPillAction(action)) throw new Error("Nothing runs this kind of job yet.");
    if (action !== "fill" && !job.prompt) throw new Error("A queued job has no prompt.");
    return { id, action, prompt: job.prompt ?? "", sourcePublicId: source.publicId, sourceHeight: source.height, productPublicId: product.publicId };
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
 * starts with its source's headline. A fill stays hidden under its ad: it is never
 * selected and is not a version.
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

    const isFill = job.action === "fill";
    const assetId = randomUUID();
    await tx.orm.public.Asset.create({
      id: assetId,
      chatId: job.chatId,
      workspaceId,
      kind: isFill ? "fill" : "variation",
      parentId: job.sourceAssetId,
      rootId: source.rootId ?? assetId,
      generationId: id,
      headline: isFill ? null : source.headline,
      ...image,
    });
    if (isFill) return true;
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

/** queued or running → failed, with a reason the user can read. */
export async function failJob(workspaceId: WorkspaceId, id: string, reason: string): Promise<boolean> {
  const { affectedRows } = await db.execute(
    db.raw.sql`UPDATE "Generation" SET "status" = 'failed', "error" = ${reason}, "finishedAt" = now()
      WHERE "id" = ${id}::uuid AND "workspaceId" = ${workspaceId} AND "status" IN ('queued', 'running')`
      .affectedCount()
      .build(),
  );
  return affectedRows === 1;
}

/**
 * Queues a failed ad again, in the same place in its reply. The key comes from
 * the failed job, so each failure can be retried once: "already" is a repeat.
 */
export async function retryJob(workspaceId: WorkspaceId, chatId: string, failedId: string): Promise<{ queued: string } | "already" | "missing"> {
  const failed = await db.orm.public.Generation.where({ id: failedId, chatId, workspaceId, status: "failed" })
    .select("messageId", "slot", "action", "sourceAssetId", "prompt")
    .first();
  if (!failed?.messageId || !failed.prompt || !isPillAction(failed.action)) return "missing";
  const source = await db.orm.public.Asset.where({ id: failed.sourceAssetId, workspaceId }).select("publicId").first();
  // Seeded chats have sample images that Cloudinary doesn't hold.
  if (!source || !isCloudinaryPublicId(source.publicId)) return "missing";

  const { messageId, slot, action, sourceAssetId, prompt } = failed;
  try {
    return {
      queued: await db.transaction((tx) =>
        insertJob(tx, { workspaceId, chatId, messageId, slot, action, sourceAssetId, prompt, key: `retry:${failedId}` }),
      ),
    };
  } catch (error) {
    if (isUniqueViolation(error)) return "already";
    throw error;
  }
}

/**
 * Queues the 16:9 fill of one finished ad. Each ad gets one, so asking again while
 * it runs or after it finished is "already". Only a failure can be tried again,
 * once each. "missing": no such ad of the caller's that Cloudinary holds.
 */
export async function queueFill(workspaceId: WorkspaceId, chatId: string, variationId: string): Promise<{ queued: string } | "already" | "missing"> {
  try {
    return await db.transaction(async (tx) => {
      const ad = await tx.orm.public.Asset.where({ chatId, workspaceId, kind: "variation", generationId: variationId }).select("id", "publicId").first();
      if (!ad || !isCloudinaryPublicId(ad.publicId)) return "missing";
      const last = await tx.orm.public.Generation.where({ sourceAssetId: ad.id, workspaceId, action: "fill" })
        .select("id", "status")
        .orderBy((g) => g.createdAt.desc())
        .first();
      if (last && last.status !== "failed") return "already";
      const key = last ? `retry:${last.id}` : `fill:${ad.id}`;
      return { queued: await insertJob(tx, { workspaceId, chatId, messageId: null, slot: 0, action: "fill", sourceAssetId: ad.id, prompt: null, key }) };
    });
  } catch (error) {
    if (isUniqueViolation(error)) return "already";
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

/** The same answer for one fill, which has no reply to ask about. */
export async function fillStatus(workspaceId: WorkspaceId, chatId: string, jobId: string): Promise<{ jobs: JobStatus[]; overdue: string[] } | null> {
  const row = await db.orm.public.Generation.where({ id: jobId, chatId, workspaceId, action: "fill" }).select("id", "status", "deadlineAt").first();
  return row && { jobs: [{ id: row.id, status: row.status }], overdue: overdueOf([row]) };
}

function overdueOf(rows: { id: string; status: VariationStatus; deadlineAt: string }[]): string[] {
  const late = Date.now() - SETTLE_GRACE_MS;
  return rows
    .filter((row) => (row.status === "queued" || row.status === "running") && new Date(row.deadlineAt).getTime() < late)
    .map((row) => row.id);
}
