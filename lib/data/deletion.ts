// Deleting rows. The images go first (lib/deletion.ts), because the rows are the
// only list of them. Every function takes the workspace and touches only its rows.

import { resultPublicId } from "@/lib/cloudinary/generate";
import type { WorkspaceId } from "@/lib/workspace";
import { db } from "@/prisma/db";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/**
 * A job that ran out of time may still get its picture: Cloudinary wasn't told to
 * stop. Nobody has measured how late one can be. Ads normally take under a minute.
 */
const LATE_PICTURE_SECONDS = 600;

/** One chat, or with no chatId the whole workspace. */
export type Target = { workspaceId: WorkspaceId; chatId?: string };

/** What to delete from Cloudinary, and the rows it was read from. */
export type Contents = { publicIds: string[]; rowIds: string[] };

/** Every workspace there is. Only for the sweep. */
export async function allWorkspaceIds(): Promise<WorkspaceId[]> {
  const rows = await db.orm.public.Workspace.select("id").orderBy((w) => w.id.asc()).all();
  return rows.map((row) => row.id as WorkspaceId);
}

/** Which of these images a chat uses, in any workspace. Only for the sweep. */
export async function usedImages(publicIds: string[]): Promise<Set<string>> {
  if (publicIds.length === 0) return new Set();
  const rows = await db.orm.public.Asset.where((a) => a.publicId.in(publicIds)).select("publicId").all();
  return new Set(rows.map((row) => row.publicId));
}

/** Who sent a chat's first prompt. Null when the chat isn't this workspace's. */
export async function chatStarter(workspaceId: WorkspaceId, chatId: string): Promise<string | null> {
  const first = await db.orm.public.Message.where({ workspaceId, chatId, role: "user" })
    .select("senderId")
    .orderBy((m) => m.seq.asc())
    .first();
  return first?.senderId ?? null;
}

/** Every image the target may have, also those of failed jobs, whose picture can arrive after all. */
export async function contentsOf({ workspaceId, chatId }: Target, from: Pick<Tx, "orm"> = db): Promise<Contents> {
  const scope = chatId ? { workspaceId, chatId } : { workspaceId };
  const assets = await from.orm.public.Asset.where(scope).select("id", "publicId").all();
  const jobs = await from.orm.public.Generation.where(scope).select("id").all();
  return {
    publicIds: [...assets.map((asset) => asset.publicId), ...jobs.map((job) => resultPublicId(job.id))],
    rowIds: [...assets, ...jobs].map((row) => row.id),
  };
}

/** Whether a picture may still arrive: a job is open, or ran out of time a moment ago. */
export async function isBusy({ workspaceId, chatId }: Target, on: Pick<Tx, "query" | "raw"> = db): Promise<boolean> {
  const rows = await on.query(
    on.raw.sql`SELECT "id"::text AS "id" FROM "Generation"
      WHERE "workspaceId" = ${workspaceId} AND (${chatId === undefined} OR "chatId"::text = ${chatId ?? ""})
        AND ("status" IN ('queued', 'running')
          OR ("status" = 'failed' AND "finishedAt" >= "deadlineAt" AND "deadlineAt" > now() - ${LATE_PICTURE_SECONDS}::int * interval '1 second'))
      LIMIT 1`
      .returnsRow({ id: "pg/text@1" })
      .build(),
  );
  return rows.length > 0;
}

/** "busy": a job is open. "changed": there is an image that wasn't deleted yet, so start again. */
export type Removed = "done" | "busy" | "changed";

async function remove(target: Target, deleted: Contents): Promise<Removed> {
  const { workspaceId, chatId } = target;
  return db.transaction(async (tx) => {
    // A new message or job needs its chat's row, so once these are locked nothing can be
    // added. Chats before the workspace, the order a prompt takes them in, or the two could
    // wait for each other.
    await tx.query(
      tx.raw.sql`SELECT "id"::text AS "id" FROM "Chat"
        WHERE "workspaceId" = ${workspaceId} AND (${chatId === undefined} OR "id"::text = ${chatId ?? ""}) ORDER BY "id" FOR UPDATE`
        .returnsRow({ id: "pg/text@1" })
        .build(),
    );
    if (!chatId) {
      await tx.query(tx.raw.sql`SELECT "id" FROM "Workspace" WHERE "id" = ${workspaceId} FOR UPDATE`.returnsRow({ id: "pg/text@1" }).build());
    }
    if (await isBusy(target, tx)) return "busy";
    const known = new Set(deleted.rowIds);
    if ((await contentsOf(target, tx)).rowIds.some((id) => !known.has(id))) return "changed";
    await tx.execute(
      chatId
        ? tx.raw.sql`DELETE FROM "Chat" WHERE "id" = ${chatId}::uuid AND "workspaceId" = ${workspaceId}`.affectedCount().build()
        : tx.raw.sql`DELETE FROM "Workspace" WHERE "id" = ${workspaceId}`.affectedCount().build(),
    );
    return "done";
  });
}

/** Deletes a chat with its messages, assets and jobs. Its ledger rows stay, so no credit comes back. */
export function removeChat(workspaceId: WorkspaceId, chatId: string, deleted: Contents): Promise<Removed> {
  return remove({ workspaceId, chatId }, deleted);
}

/** Deletes everything a workspace has. Done already counts as done. */
export function removeWorkspace(workspaceId: WorkspaceId, deleted: Contents): Promise<Removed> {
  return remove({ workspaceId }, deleted);
}
