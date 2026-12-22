import "server-only";
import { setTimeout as sleep } from "node:timers/promises";
import { checkGeneration, claimResult, GenerationRefused, startGeneration } from "@/lib/cloudinary/generate";
import { runEffect, runFill, runUpscale } from "@/lib/cloudinary/effects";
import { claimJob, type ClaimedJob, completeJob, DEADLINE_SECONDS, failJob, NO_ANSWER_SECONDS, saveTask } from "@/lib/data/generations";
import { take } from "@/lib/data/rate-limits";
import type { WorkspaceId } from "@/lib/workspace";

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

/** Errors can carry request options, so log the message only, without URLs: a signed one opens a private image. */
function log(what: string, id: string, error: unknown) {
  // Cloudinary rejects with plain objects: the Upload API puts the message on top, the Admin API under "error".
  const { message, error: inner } = (error ?? {}) as { message?: string; error?: { message?: string } };
  console.error(`${what} (generation ${id}): ${(message ?? inner?.message)?.replace(/https?:\S+/g, "(url)") ?? "unknown error"}`);
}

/** Runs these jobs side by side. Never throws, because it runs after the response. */
export async function runJobs(workspaceId: WorkspaceId, ids: string[]): Promise<void> {
  await Promise.all(ids.map((id) => runJob(workspaceId, id).catch((error: unknown) => log("A job stopped", id, error))));
}

/** Starts a job once. Returns the task to follow, or null when an effect has already finished. */
async function start(workspaceId: WorkspaceId, job: ClaimedJob): Promise<string | null> {
  const { id: generationId, action, prompt, sourcePublicId, sourceWidth: width, sourceHeight: height } = job;
  if (action === "fill") {
    await runFill({ workspaceId, generationId, sourcePublicId, height });
    return null;
  }
  if (action === "upscale") {
    await runUpscale({ workspaceId, generationId, sourcePublicId, width, height });
    return null;
  }
  if (action === "background" || action === "remove") {
    await runEffect({ workspaceId, generationId, sourcePublicId, effect: action, text: prompt });
    return null;
  }
  const source = { publicId: sourcePublicId, providerAssetId: job.sourceProviderId };
  const product = { publicId: job.productPublicId, providerAssetId: job.productProviderId };
  const references = action === "edit" ? [source, product] : [source];
  return startGeneration({ generationId, references, prompt });
}

async function runJob(workspaceId: WorkspaceId, id: string): Promise<void> {
  const giveUpAt = Date.now() + DEADLINE_SECONDS * 1_000;
  const job = await claimJob(workspaceId, id);
  if (!job) return;

  let taskId: string | null = null;
  let made = false;
  try {
    taskId = await start(workspaceId, job);
    made = taskId === null;
  } catch (error) {
    log("A start failed", id, error);
    if (error instanceof GenerationRefused) {
      await failJob(workspaceId, id, error.status === 400 || error.status === 422 ? REASON.refused : REASON.unavailable);
      return;
    }
    // It may have started. Starting again could pay twice, so look for the result instead.
  }
  if (taskId) await saveTask(workspaceId, id, taskId).catch((error: unknown) => log("A task id wasn't saved", id, error));

  let missing = 0;
  while (Date.now() < giveUpAt) {
    if (!made || missing > 0) await sleep(made || taskId ? CHECK_EVERY_MS : LOOK_EVERY_MS);
    try {
      const state = made ? "completed" : taskId ? await checkGeneration(taskId) : null;
      if (state === "running") continue;
      if (state === "failed") {
        await failJob(workspaceId, id, REASON.failed);
        return;
      }
      const image = await claimResult(workspaceId, id);
      if (image) {
        await completeJob(workspaceId, id, image);
        return;
      }
      if (state === "completed" && (missing += 1) >= MAX_MISSING) {
        await failJob(workspaceId, id, REASON.lost);
        return;
      }
    } catch (error) {
      log("A check failed", id, error);
      if (made) await sleep(CHECK_EVERY_MS);
    }
  }
  await settleJob(workspaceId, id);
}

/**
 * Finishes jobs whose deadline passed: with their image if there is one, as failed
 * if not. Safe to repeat and to run side by side. Never throws. Returns how many
 * are still open, because Cloudinary couldn't be asked.
 */
export async function settleJobs(workspaceId: WorkspaceId, ids: string[]): Promise<number> {
  const settled = await Promise.all(
    ids.map((id) =>
      settleJob(workspaceId, id).catch((error: unknown) => {
        log("A late job wasn't settled", id, error);
        return false;
      }),
    ),
  );
  return settled.filter((done) => !done).length;
}

/**
 * settleJobs() for what people trigger: visits and polls. Each job gets one look
 * every 30 s, however many tabs are open, so an outage at Cloudinary can't use up
 * its hourly calls. Never throws.
 */
export async function settleDue(workspaceId: WorkspaceId, ids: string[]): Promise<void> {
  const due = await Promise.all(
    ids.map((id) =>
      take("settle", id).catch((error: unknown) => {
        log("A late job's turn couldn't be checked", id, error);
        return false;
      }),
    ),
  );
  await settleJobs(workspaceId, ids.filter((_, index) => due[index]));
}

/** False when the job has to wait for another look. */
async function settleJob(workspaceId: WorkspaceId, id: string): Promise<boolean> {
  let image;
  try {
    image = await claimResult(workspaceId, id);
  } catch (error) {
    // Cloudinary can't say. Ask again later, but don't keep the user's credit for more than an hour.
    log("A late job's picture couldn't be looked up", id, error);
    return failJob(workspaceId, id, REASON.late, { pastDeadline: NO_ANSWER_SECONDS });
  }
  if (image && (await completeJob(workspaceId, id, image))) return true;
  await failJob(workspaceId, id, REASON.late);
  return true;
}
