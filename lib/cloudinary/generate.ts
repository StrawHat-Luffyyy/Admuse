import "server-only";
import { createHmac } from "node:crypto";
import { z } from "zod";
import { cloudinary, credentials, isNotFound, withTimeout } from "@/lib/cloudinary/client";
import { imageModel } from "@/lib/cloudinary/image-models";
import { ownerOf } from "@/lib/cloudinary/owner";
import { reasonOf } from "@/lib/log";
import type { WorkspaceId } from "@/lib/workspace";

// One ad, made by Cloudinary Image Generation. Results live at
// generations/<generationId>-<code>, so any process can find one without its task id.
// Cloudinary stores a result as public "upload" whatever the preset says, so
// makePrivate() moves it to "authenticated" before anyone is shown it.

const START_TIMEOUT_MS = 20_000;
const CHECK_TIMEOUT_MS = 10_000;

/** The upload preset for results. npm run setup:cloudinary creates it. */
export const RESULTS_PRESET = "admuse_results";

const RESULTS_FOLDER = "generations/";

/**
 * Where a generation's result lives. A result is public for a moment, and the browser
 * knows the id, so the address ends in a code only the server can work out.
 */
export function resultPublicId(generationId: string): string {
  const code = createHmac("sha256", credentials().api_secret).update(generationId).digest("hex").slice(0, 32);
  return `${RESULTS_FOLDER}${generationId}-${code}`;
}

/**
 * The generation an address names, or null. Addresses from before plan 19 have no code.
 * The code isn't compared, because it may have been made with an earlier secret.
 */
export function generationIdOf(publicId: string): string | null {
  const id = /^generations\/([0-9a-f-]{36})(?:-[0-9a-f]{32})?$/.exec(publicId)?.[1];
  return z.uuid().safeParse(id).data ?? null;
}

/** Cloudinary answered and said no, so nothing is being made. Any other error leaves the outcome unknown. */
export class GenerationRefused extends Error {
  constructor(
    readonly status: number,
    detail: string,
  ) {
    super(`Cloudinary refused the generation (${status}): ${detail}`);
  }
}

async function call(path: string, timeoutMs: number, body?: object): Promise<{ status: number; json: unknown }> {
  const { cloud_name, api_key, api_secret } = credentials();
  const response = await fetch(`https://api.cloudinary.com/v2/generate/${cloud_name}/${path}`, {
    method: body ? "POST" : "GET",
    headers: {
      authorization: `Basic ${Buffer.from(`${api_key}:${api_secret}`).toString("base64")}`,
      "content-type": "application/json",
    },
    body: body && JSON.stringify(body),
    cache: "no-store",
    signal: AbortSignal.timeout(timeoutMs),
  });
  return { status: response.status, json: await response.json().catch(() => null) };
}

/** An image to work from. Rows from before plan 14 have no providerAssetId, so theirs is looked up. */
type Reference = { publicId: string; providerAssetId?: string | null };

/** Runs before anything starts, so a failure here is a definite no. Spends one Admin API call. */
async function assetIdOf(publicId: string): Promise<string> {
  const found: unknown = await withTimeout(
    cloudinary.api.resource(publicId, { ...credentials(), resource_type: "image", type: "authenticated" }),
  ).catch((error: unknown) => {
    throw new GenerationRefused(isNotFound(error) ? 404 : 503, "a reference image couldn't be read");
  });
  return z.object({ asset_id: z.string().min(1) }).parse(found).asset_id;
}

const started = z.object({ data: z.object({ task_id: z.string().min(1) }) });

/**
 * Starts one image and returns its task id. The prompt calls the references [1],
 * [2] and so on, by their order. Never call it twice for one
 * generation: a second start is a second bill.
 */
export async function startGeneration(input: { generationId: string; references: Reference[]; prompt: string }): Promise<string> {
  const assetIds = await Promise.all(input.references.map(({ publicId, providerAssetId }) => providerAssetId ?? assetIdOf(publicId)));

  const { status, json } = await call("image_to_image", START_TIMEOUT_MS, {
    prompt: input.prompt,
    reference_images: assetIds.map((asset_id) => ({ source_type: "managed_asset", asset_id })),
    model: { id: imageModel() },
    image_size: { aspect_ratio: "1:1", resolution: "1K" },
    format: "jpeg",
    async: true,
    target: { target_type: "managed_asset", public_id: resultPublicId(input.generationId), upload_preset: RESULTS_PRESET },
  });
  if (status >= 400 && status < 500 && status !== 408) throw new GenerationRefused(status, reasonOf(json));
  const parsed = started.safeParse(json);
  if (!parsed.success) throw new Error(`Cloudinary's answer to a start was not a task (${status}).`);
  return parsed.data.data.task_id;
}

/** The docs don't show a failed task, so its reason is looked for beside the status and on top. */
const task = z.object({ data: z.object({ status: z.string(), error: z.unknown().optional() }) });

export type TaskState = "running" | "completed" | "failed";

/** Where a task is. A status we don't know counts as running: the deadline ends it. */
export async function checkGeneration(taskId: string): Promise<TaskState> {
  const { status, json } = await call(`tasks/${encodeURIComponent(taskId)}`, CHECK_TIMEOUT_MS);
  const parsed = task.safeParse(json);
  if (!parsed.success) throw new Error(`Cloudinary's answer about a task wasn't readable (${status}).`);
  const state = parsed.data.data.status;
  if (state === "failed") console.error(`Cloudinary failed a generation task (${status}): ${reasonOf(parsed.data.data.error ? parsed.data.data : json)}`);
  return state === "completed" || state === "failed" ? state : "running";
}

export type ResultImage = { publicId: string; providerAssetId?: string; width: number; height: number; format: string };

const resource = z.object({
  asset_id: z.string().min(1),
  public_id: z.string(),
  type: z.literal("authenticated"),
  resource_type: z.literal("image"),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  format: z.string().min(1),
  tags: z.array(z.string()),
});

/**
 * Makes a finished result private, tags it with its owner and returns it. Null
 * when there is no result (yet). Safe to repeat: it finishes whatever an earlier
 * call left undone.
 */
export async function claimResult(workspaceId: WorkspaceId, generationId: string): Promise<ResultImage | null> {
  const publicId = resultPublicId(generationId);
  try {
    await withTimeout(
      cloudinary.uploader.rename(publicId, publicId, {
        ...credentials(),
        resource_type: "image",
        type: "upload",
        to_type: "authenticated",
        overwrite: false,
        invalidate: true,
      }),
    );
  } catch (error) {
    // Not there: never made, not made yet, or already private. The next call tells which.
    if (!isNotFound(error)) throw error;
  }

  let updated: unknown;
  try {
    updated = await withTimeout(
      cloudinary.api.update(publicId, { ...credentials(), resource_type: "image", type: "authenticated", tags: ownerOf(workspaceId).tag }),
    );
  } catch (error) {
    if (isNotFound(error)) return null;
    throw error;
  }
  const { public_id, asset_id, width, height, format, tags } = resource.parse(updated);
  if (public_id !== publicId || !tags.includes(ownerOf(workspaceId).tag)) throw new Error("Cloudinary returned a different image than the one asked for.");
  return { publicId, providerAssetId: asset_id, width, height, format };
}

const unclaimedPage = z.object({ resources: z.array(z.object({ public_id: z.string() })), next_cursor: z.string().optional() });

/**
 * One page of results that are still public, so no job has claimed them: some are
 * being made right now, and some came after their job failed. Other projects can
 * share the account, so a name may be nobody's here. Spends one Admin API call.
 */
export async function unclaimedResults(cursor?: string): Promise<{ publicIds: string[]; next?: string }> {
  const page: unknown = await withTimeout(
    cloudinary.api.resources({ ...credentials(), resource_type: "image", type: "upload", prefix: RESULTS_FOLDER, max_results: 500, next_cursor: cursor }),
  );
  const { resources, next_cursor } = unclaimedPage.parse(page);
  return { publicIds: resources.map((resource) => resource.public_id), next: next_cursor };
}
