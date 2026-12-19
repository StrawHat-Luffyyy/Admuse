import "server-only";
import { setTimeout as sleep } from "node:timers/promises";
import { checkGeneration, claimResult, GenerationRefused, startGeneration } from "@/lib/cloudinary/generate";
import { claimJob, completeJob, DEADLINE_SECONDS, failJob, saveTask } from "@/lib/data/generations";

// Runs queued ads. The database row is the job: this process may die at any
// point, and settleJobs() finishes the job later from the row and the result's
// fixed place in Cloudinary.

const CHECK_EVERY_MS = 2_000;
/** Looking for a result by name spends Admin API calls, which are limited per hour. */
const LOOK_EVERY_MS = 10_000;
const MAX_MISSING = 3;

const REASON = {
  refused: "The image service turned this one down.",
  unavailable: "Image generation isn't available right now.",
  failed: "The image service couldn't make this one.",
  lost: "The image was made but couldn't be saved.",
  late: "This one took too long.",
};

/** Errors can carry request options, so log the message only. */
function log(what: string, id: string, error: unknown) {
  const message = error instanceof Error ? error.message : (error as { error?: { message?: string } } | null)?.error?.message;
  console.error(`${what} (generation ${id}): ${message ?? "unknown error"}`);
}

/** Runs these jobs side by side. Never throws, because it runs after the response. */
export async function runJobs(userId: string, ids: string[]): Promise<void> {
  await Promise.all(ids.map((id) => runJob(userId, id).catch((error: unknown) => log("A job stopped", id, error))));
}

async function runJob(userId: string, id: string): Promise<void> {
  const giveUpAt = Date.now() + DEADLINE_SECONDS * 1_000;
  const job = await claimJob(userId, id);
  if (!job) return;

  let taskId: string | null = null;
  try {
    taskId = await startGeneration({ generationId: id, productPublicId: job.productPublicId, prompt: job.prompt });
  } catch (error) {
    log("A start failed", id, error);
    if (error instanceof GenerationRefused) {
      await failJob(userId, id, error.status === 400 || error.status === 422 ? REASON.refused : REASON.unavailable);
      return;
    }
    // It may have started. Starting again could pay twice, so look for the result instead.
  }
  if (taskId) await saveTask(userId, id, taskId).catch((error: unknown) => log("A task id wasn't saved", id, error));

  let missing = 0;
  while (Date.now() < giveUpAt) {
    await sleep(taskId ? CHECK_EVERY_MS : LOOK_EVERY_MS);
    try {
      const state = taskId ? await checkGeneration(taskId) : null;
      if (state === "running") continue;
      if (state === "failed") {
        await failJob(userId, id, REASON.failed);
        return;
      }
      const image = await claimResult(userId, id);
      if (image) {
        await completeJob(userId, id, image);
        return;
      }
      if (state === "completed" && (missing += 1) >= MAX_MISSING) {
        await failJob(userId, id, REASON.lost);
        return;
      }
    } catch (error) {
      log("A check failed", id, error);
    }
  }
  await settleJob(userId, id);
}

/** Finishes jobs whose deadline passed: with their image if there is one, as failed if not. */
export async function settleJobs(userId: string, ids: string[]): Promise<void> {
  await Promise.all(ids.map((id) => settleJob(userId, id).catch((error: unknown) => log("A late job wasn't settled", id, error))));
}

async function settleJob(userId: string, id: string): Promise<void> {
  // When Cloudinary can't be asked this throws, and the next look tries again.
  const image = await claimResult(userId, id);
  if (image && (await completeJob(userId, id, image))) return;
  await failJob(userId, id, REASON.late);
}
