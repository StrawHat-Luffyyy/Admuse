import "server-only";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { cloudinary, credentials, withTimeout } from "@/lib/cloudinary/client";
import { UPLOAD_FORMATS, UPLOAD_MAX_BYTES, type SignedUpload } from "@/lib/upload";

// Product photos live at admuse/users/<userId>/products/<uploadId>. The browser
// only ever holds the uploadId: the path is rebuilt from the session's userId,
// so a request can't name another user's file.

function productFolder(userId: string): string {
  return `admuse/users/${userId}/products`;
}

function productPublicId(userId: string, uploadId: string): string {
  return `${productFolder(userId)}/${uploadId}`;
}

/** Signs one upload to a new private place in the user's folder. Cloudinary accepts it for an hour. */
export function signUpload(userId: string): SignedUpload {
  const { cloud_name, api_key, api_secret } = credentials();
  const uploadId = randomUUID();
  const params = {
    allowed_formats: UPLOAD_FORMATS.join(","),
    asset_folder: productFolder(userId),
    // A second upload with the same signature keeps the first file.
    overwrite: "false",
    public_id: productPublicId(userId, uploadId),
    tags: `user:${userId}`,
    timestamp: String(Math.floor(Date.now() / 1000)),
    type: "authenticated",
  };
  return {
    uploadId,
    url: `https://api.cloudinary.com/v1_1/${cloud_name}/image/upload`,
    fields: { ...params, api_key, signature: cloudinary.utils.api_sign_request(params, api_secret) },
  };
}

export type UploadedPhoto = { publicId: string; width: number; height: number; format: string };

const resource = z.object({
  public_id: z.string(),
  resource_type: z.literal("image"),
  type: z.literal("authenticated"),
  format: z.enum(UPLOAD_FORMATS),
  bytes: z.number().int().positive().max(UPLOAD_MAX_BYTES),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  tags: z.array(z.string()),
});

function isNotFound(error: unknown): boolean {
  return (error as { error?: { http_code?: number } } | null)?.error?.http_code === 404;
}

/**
 * Asks Cloudinary for the photo this user uploaded. Null when there is none or
 * it isn't an acceptable private image of theirs. Throws when Cloudinary can't
 * be asked, which is not the same answer.
 */
export async function findUpload(userId: string, uploadId: string): Promise<UploadedPhoto | null> {
  const publicId = productPublicId(userId, uploadId);
  let found: unknown;
  try {
    found = await withTimeout(
      cloudinary.api.resource(publicId, { ...credentials(), resource_type: "image", type: "authenticated" }),
    );
  } catch (error) {
    if (isNotFound(error)) return null;
    throw error;
  }
  const parsed = resource.safeParse(found);
  if (!parsed.success) return null;
  const { public_id, width, height, format, tags } = parsed.data;
  if (public_id !== publicId || !tags.includes(`user:${userId}`)) return null;
  return { publicId, width, height, format };
}
