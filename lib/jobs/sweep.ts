import "server-only";
import { deleteImages } from "@/lib/cloudinary/delete";
import { generationIdOf, unclaimedResults } from "@/lib/cloudinary/generate";
import { overdueEverywhere, type OverdueJob, statusesOf } from "@/lib/data/generations";
import { forgetOldCounts } from "@/lib/data/rate-limits";
import { settleJobs } from "@/lib/jobs/run";

// The timer's work, for workspaces nobody visits. It is the one place that reads
// jobs of every workspace, so it returns only counts, and settles each job under
// the job's own workspace. Safe to repeat and to run beside visits.

const MAX_JOBS = 50;
const AT_ONCE = 5;
/** Settling takes 200 s at worst. Looking for pictures stops here, inside the route's 300 s. */
const STOP_AFTER_MS = 240_000;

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
};

export async function sweep(): Promise<Swept> {
  const stopAt = Date.now() + STOP_AFTER_MS;
  const jobs = await settleEach(await overdueEverywhere(MAX_JOBS));
  // Logged before the pictures, so it isn't lost if Cloudinary stops answering.
  console.log(`Sweep: ${jobs.settled} late jobs settled, ${jobs.left} left for later.`);
  const forgotten = await forgetOldCounts();
  console.log(`Sweep: ${forgotten} old rate limit counters deleted.`);
  const pictures = await deleteLatePictures(stopAt);
  console.log(`Sweep: ${pictures.deleted} late pictures deleted, ${pictures.unknown} unknown pictures left alone.`);
  return { ...jobs, ...pictures, forgotten };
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
