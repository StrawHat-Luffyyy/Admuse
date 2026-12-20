import "server-only";
import { z } from "zod";
import { cloudinary, credentials, withTimeout } from "@/lib/cloudinary/client";

// Deleting images for good. The caller proves they may go: nothing here checks an owner.

/** Cloudinary's limit for one call. */
const MAX_PER_CALL = 100;

const answer = z.object({ deleted: z.record(z.string(), z.string()) });

/** Deletes these images and returns how many were there. Safe to repeat: one that is already gone isn't an error. */
export async function deleteImages(publicIds: string[], type: "upload" | "authenticated"): Promise<number> {
  let deleted = 0;
  for (let start = 0; start < publicIds.length; start += MAX_PER_CALL) {
    const result: unknown = await withTimeout(
      cloudinary.api.delete_resources(publicIds.slice(start, start + MAX_PER_CALL), { ...credentials(), resource_type: "image", type, invalidate: true }),
    );
    deleted += Object.values(answer.parse(result).deleted).filter((state) => state === "deleted").length;
  }
  return deleted;
}
