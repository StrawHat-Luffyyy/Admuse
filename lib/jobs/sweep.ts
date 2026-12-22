import "server-only";
import { type Directory, goneOwners } from "@/lib/account/gone";
import { deleteImages, RESOURCE_TYPES } from "@/lib/cloudinary/delete";
import { generationIdOf, unclaimedResults } from "@/lib/cloudinary/generate";
import { type StoredUpload, storedUploads } from "@/lib/cloudinary/uploads";
import { auditCredits } from "@/lib/data/audit";
import { allWorkspaceIds, usedImages } from "@/lib/data/deletion";
import { overdueEverywhere, type OverdueJob, statusesOf } from "@/lib/data/generations";
import { forgetOldCounts } from "@/lib/data/rate-limits";
import { emptyWorkspace } from "@/lib/deletion";
import { settleJobs } from "@/lib/jobs/run";
import { reasonOf } from "@/lib/log";
import type { WorkspaceId } from "@/lib/workspace";
import { db } from "@/prisma/db";

// The timer's work, for workspaces nobody visits. It is the one place that reads
// every workspace, so it returns only counts, and changes each thing under its own
// workspace. Safe to repeat and to run beside visits. It deletes people's data by
// itself, so it deletes only on proof that something is gone: no answer, an error
// or an empty answer is never proof.

const MAX_JOBS = 50;
const AT_ONCE = 5;
/** Settling takes 200 s at worst. The other parts start nothing new here, inside the route's 300 s. */
const STOP_AFTER_MS = 240_000;
/** Workspaces emptied per run. A mistake can't do more damage than this in a day. */
const MAX_EMPTIED = 5;
/** An upload's signature works for an hour, and a tab may stay open much longer. */
const UNUSED_AFTER_MS = 24 * 60 * 60 * 1_000;

export type Swept = {
  /** Late jobs finished or refunded, also by someone else meanwhile. */
  settled: number;
  /** Late jobs Cloudinary couldn't answer for. The next run asks again. */
  left: number;
  /** Pictures that arrived after their job failed. */
  deleted: number;
  /** Public pictures that aren't a job here. They are never touched. */
  unknown: number;
  /** Rate limit counters whose time is long over. */
  forgotten: number;
  /** Credit totals that don't add up. npm run audit:credits names them. */
  mismatches: number;
  /** Jobs still open more than a day after their deadline. */
  dayLate: number;
  /** Workspaces deleted because their owner is gone from Clerk. */
  emptied: number;
  /** The same, but an ad may still arrive. The next run tries again. */
  busy: number;
  /** Uploads deleted because no chat used them. */
  unused: number;
  /** The parts that stopped early. The others still ran. */
  failed: string[];
};

/** Whether somebody has to look. The route answers 500 then, and GitHub sends an email. */
export function needsAttention({ failed, mismatches, dayLate }: Swept): boolean {
  return failed.length > 0 || mismatches > 0 || dayLate > 0;
}

export async function sweep(clerk: Directory): Promise<Swept> {
  const stopAt = Date.now() + STOP_AFTER_MS;
  const swept: Swept = { settled: 0, left: 0, deleted: 0, unknown: 0, forgotten: 0, mismatches: 0, dayLate: 0, emptied: 0, busy: 0, unused: 0, failed: [] };
  /** Each part logs its counts itself, so they aren't lost if a later part never returns. */
  const part = async (name: string, work: () => Promise<Partial<Swept>>) => {
    try {
      const counts = await work();
      Object.assign(swept, counts);
      console.log(`Sweep, ${name}: ${JSON.stringify(counts)}`);
    } catch (error) {
      swept.failed.push(name);
      console.error(`Sweep, ${name} stopped: ${reasonOf(error)}`);
    }
  };
  await part("late jobs", async () => settleEach(await overdueEverywhere(MAX_JOBS)));
  await part("credit audit", audit);
  await part("old counters", async () => ({ forgotten: await forgetOldCounts() }));
  await part("late pictures", () => deleteLatePictures(stopAt));
  await part("gone owners", async () => emptyEach(await goneOwners(clerk, await allWorkspaceIds(), MAX_EMPTIED), stopAt));
  await part("unused uploads", async () => ({ unused: await deleteUnused(await unusedUploads({ stopAt }), stopAt) }));
  return swept;
}

/** What a sweep would delete for good now, except late pictures. Deletes nothing. */
export async function sweepList(clerk: Directory): Promise<{ owners: WorkspaceId[]; uploads: StoredUpload[] }> {
  return { owners: await goneOwners(clerk, await allWorkspaceIds(), MAX_EMPTIED), uploads: await unusedUploads() };
}

async function audit(): Promise<Pick<Swept, "mismatches" | "dayLate">> {
  const findings = await auditCredits(db);
  const dayLate = findings.filter(({ kind }) => kind === "overdue").length;
  return { mismatches: findings.length - dayLate, dayLate };
}

/** Deletes everything these workspaces have. One that fails doesn't stop the next, but the part fails. */
export async function emptyEach(owners: WorkspaceId[], stopAt = Date.now() + STOP_AFTER_MS): Promise<Pick<Swept, "emptied" | "busy">> {
  const counts = { emptied: 0, busy: 0 };
  let failure: unknown;
  let failures = 0;
  for (const workspaceId of owners) {
    if (Date.now() >= stopAt) break;
    try {
      if ((await emptyWorkspace(workspaceId)) === "done") counts.emptied += 1;
      else counts.busy += 1;
    } catch (error) {
      failure = error;
      failures += 1;
    }
  }
  if (failures > 0) throw new Error(`${failures} of ${owners.length} workspaces weren't emptied, ${counts.emptied} were: ${reasonOf(failure)}`);
  return counts;
}

/** Uploads from before this moment that no chat uses. The options are for the check script. */
export async function unusedUploads({ stopAt = Date.now() + STOP_AFTER_MS, before = new Date(Date.now() - UNUSED_AFTER_MS), prefix }: { stopAt?: number; before?: Date; prefix?: string } = {}): Promise<StoredUpload[]> {
  const unused: StoredUpload[] = [];
  let found = 0;
  let used = 0;
  for (const resourceType of RESOURCE_TYPES) {
    let cursor: string | undefined;
    do {
      const page = await storedUploads(resourceType, cursor, prefix);
      // A chat only ever uses the image, so a raw file or video of the same name isn't in use.
      const inUse = resourceType === "image" ? await usedImages(page.uploads.map(({ publicId }) => publicId)) : new Set<string>();
      found += page.uploads.length;
      used += inUse.size;
      unused.push(...page.uploads.filter(({ publicId, createdAt }) => createdAt < before && !inUse.has(publicId)));
      cursor = page.next;
    } while (cursor && Date.now() < stopAt);
  }
  if (found > 0 && used === 0) {
    // That means this database and this Cloudinary account don't belong together.
    console.log(`No chat uses any of ${found} uploads, so all of them are left alone.`);
    return [];
  }
  return unused;
}

/** Cloudinary's limit for one call, so the rows are read right before each. */
const DELETE_AT_ONCE = 100;

export async function deleteUnused(uploads: StoredUpload[], stopAt = Date.now() + STOP_AFTER_MS): Promise<number> {
  let count = 0;
  for (const resourceType of RESOURCE_TYPES) {
    const ids = uploads.filter((upload) => upload.resourceType === resourceType).map(({ publicId }) => publicId);
    for (let start = 0; start < ids.length && Date.now() < stopAt; start += DELETE_AT_ONCE) {
      const batch = ids.slice(start, start + DELETE_AT_ONCE);
      // Somebody may have started a chat with one since.
      const inUse = resourceType === "image" ? await usedImages(batch) : new Set<string>();
      count += await deleteImages(batch.filter((id) => !inUse.has(id)), "authenticated", resourceType);
    }
  }
  return count;
}

export async function settleEach(jobs: OverdueJob[]): Promise<Pick<Swept, "settled" | "left">> {
  let left = 0;
  for (let start = 0; start < jobs.length; start += AT_ONCE) {
    const counts = await Promise.all(jobs.slice(start, start + AT_ONCE).map((job) => settleJobs(job.workspaceId, [job.id])));
    left += counts.reduce((sum, count) => sum + count, 0);
  }
  return { settled: jobs.length - left, left };
}

/** Deletes a picture only when its name is the id of a failed job here. Failed is final, so no job can still claim it. */
export async function deleteLatePictures(stopAt = Date.now() + STOP_AFTER_MS): Promise<Pick<Swept, "deleted" | "unknown">> {
  let deleted = 0;
  let unknown = 0;
  let cursor: string | undefined;
  do {
    const page = await unclaimedResults(cursor);
    const results = page.publicIds.map((publicId) => ({ publicId, id: generationIdOf(publicId) }));
    const jobs = await statusesOf(results.flatMap(({ id }) => id ?? []));
    // The address that was found, not one made again: it may be from before the code, or from another secret.
    const late = results.filter(({ id }) => id && jobs.get(id) === "failed").map(({ publicId }) => publicId);
    deleted += await deleteImages(late, "upload");
    unknown += results.filter(({ id }) => !id || !jobs.has(id)).length;
    cursor = page.next;
  } while (cursor && Date.now() < stopAt);
  return { deleted, unknown };
}
