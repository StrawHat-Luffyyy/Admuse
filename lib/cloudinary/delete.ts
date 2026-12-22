import "server-only";
import { z } from "zod";
import { cloudinary, credentials, withTimeout } from "@/lib/cloudinary/client";
import { isCloudinaryPublicId } from "@/lib/cloudinary/delivery";
import { ownerOf } from "@/lib/cloudinary/owner";
import type { WorkspaceId } from "@/lib/workspace";

// Deleting images for good. The caller proves they may go: nothing here checks an
// owner. Every call is safe to repeat, because an image that is already gone isn't
// an error, and throws unless all of its images are gone.

const TIMEOUT_MS = 30_000;
/** Cloudinary's limit for one call. */
const MAX_PER_CALL = 100;

/** Photos are images. The other two can only be there if an upload was sent to another address than ours. */
export const RESOURCE_TYPES = ["image", "raw", "video"] as const;
export type ResourceType = (typeof RESOURCE_TYPES)[number];

const answer = z.object({
  deleted: z.record(z.string(), z.string()),
  partial: z.boolean().optional(),
  next_cursor: z.string().optional(),
});

/** Deletes these images and returns how many were there. */
export async function deleteImages(publicIds: string[], type: "upload" | "authenticated", resourceType: ResourceType = "image"): Promise<number> {
  let count = 0;
  for (let start = 0; start < publicIds.length; start += MAX_PER_CALL) {
    const batch = publicIds.slice(start, start + MAX_PER_CALL);
    const { deleted } = answer.parse(
      await withTimeout(cloudinary.api.delete_resources(batch, { ...credentials(), resource_type: resourceType, type, invalidate: true }), TIMEOUT_MS),
    );
    const left = batch.filter((id) => deleted[id] !== "deleted" && deleted[id] !== "not_found");
    if (left.length > 0) throw new Error(`Cloudinary didn't delete ${left.length} of ${batch.length} images.`);
    count += batch.filter((id) => deleted[id] === "deleted").length;
  }
  return count;
}

/**
 * Deletes what rows point at. A result is public until its job claims it, so each
 * id is looked for in both places. Ids Cloudinary doesn't hold, like the samples, are skipped.
 */
export async function deleteSavedImages(publicIds: string[]): Promise<void> {
  const ids = [...new Set(publicIds)].filter(isCloudinaryPublicId);
  await Promise.all([deleteImages(ids, "authenticated"), deleteImages(ids, "upload")]);
}

/** Deletes every file tagged with this workspace, such as photos uploaded for a chat that was never started. */
export async function deleteImagesOf(workspaceId: WorkspaceId): Promise<void> {
  await Promise.all(RESOURCE_TYPES.map((resourceType) => deleteTagged(ownerOf(workspaceId).tag, resourceType)));
}

async function deleteTagged(tag: string, resourceType: ResourceType): Promise<void> {
  let cursor: string | undefined;
  do {
    const page = answer.parse(
      await withTimeout(
        cloudinary.api.delete_resources_by_tag(tag, {
          ...credentials(),
          resource_type: resourceType,
          invalidate: true,
          ...(cursor && { next_cursor: cursor }),
        }),
        TIMEOUT_MS,
      ),
    );
    cursor = page.partial ? page.next_cursor : undefined;
  } while (cursor);
}
