import "server-only";
import { z } from "zod";
import { cloudinary, credentials, withTimeout } from "@/lib/cloudinary/client";
import { isCloudinaryPublicId } from "@/lib/cloudinary/delivery";
import { ownerOf } from "@/lib/cloudinary/owner";
import type { WorkspaceId } from "@/lib/workspace";

// Deleting images for good. Every call is safe to repeat: an image that is
// already gone counts as deleted. Each throws unless all of its images are gone.

const TIMEOUT_MS = 30_000;
/** The most ids Cloudinary takes at once. */
const BATCH = 100;

const answer = z.object({
  deleted: z.record(z.string(), z.string()),
  partial: z.boolean().optional(),
  next_cursor: z.string().optional(),
});

/**
 * Deletes these images. A result is public until its job claims it, so each id is
 * looked for in both places. Ids Cloudinary doesn't hold, like the samples, are skipped.
 */
export async function deleteImages(publicIds: string[]): Promise<void> {
  const ids = [...new Set(publicIds)].filter(isCloudinaryPublicId);
  for (let start = 0; start < ids.length; start += BATCH) {
    const batch = ids.slice(start, start + BATCH);
    await Promise.all(
      ["authenticated", "upload"].map(async (type) => {
        const { deleted } = answer.parse(
          await withTimeout(cloudinary.api.delete_resources(batch, { ...credentials(), resource_type: "image", type, invalidate: true }), TIMEOUT_MS),
        );
        const left = batch.filter((id) => deleted[id] !== "deleted" && deleted[id] !== "not_found");
        if (left.length > 0) throw new Error(`Cloudinary didn't delete ${left.length} of ${batch.length} images.`);
      }),
    );
  }
}

/** Deletes everything tagged with this workspace, such as photos uploaded for a chat that was never started. */
export async function deleteImagesOf(workspaceId: WorkspaceId): Promise<void> {
  let cursor: string | undefined;
  do {
    const page = answer.parse(
      await withTimeout(
        cloudinary.api.delete_resources_by_tag(ownerOf(workspaceId).tag, {
          ...credentials(),
          resource_type: "image",
          invalidate: true,
          ...(cursor && { next_cursor: cursor }),
        }),
        TIMEOUT_MS,
      ),
    );
    cursor = page.partial ? page.next_cursor : undefined;
  } while (cursor);
}
