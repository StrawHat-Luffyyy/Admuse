import "server-only";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { cloudinary, credentials, isNotFound, withTimeout } from "@/lib/cloudinary/client";
import type { ResourceType } from "@/lib/cloudinary/delete";
import { ownerOf } from "@/lib/cloudinary/owner";
import { UPLOAD_FORMATS, UPLOAD_MAX_BYTES, type SignedUpload } from "@/lib/upload";
import type { WorkspaceId } from "@/lib/workspace";

// Product photos live at <the workspace's folder>/products/<uploadId>. The browser
// only ever holds the uploadId: the path is rebuilt from the session's workspace,
// so a request can't name another workspace's file.

function productFolder(workspaceId: WorkspaceId): string {
  return `${ownerOf(workspaceId).folder}/products`;
}

function productPublicId(workspaceId: WorkspaceId, uploadId: string): string {
  return `${productFolder(workspaceId)}/${uploadId}`;
}

/** Signs one upload to a new private place in the workspace's folder. Cloudinary accepts it for an hour. */
export function signUpload(workspaceId: WorkspaceId): SignedUpload {
  const { cloud_name, api_key, api_secret } = credentials();
  const uploadId = randomUUID();
  const params = {
    allowed_formats: UPLOAD_FORMATS.join(","),
    asset_folder: productFolder(workspaceId),
    // A second upload with the same signature keeps the first file.
    overwrite: "false",
    public_id: productPublicId(workspaceId, uploadId),
    tags: ownerOf(workspaceId).tag,
    timestamp: String(Math.floor(Date.now() / 1000)),
    type: "authenticated",
  };
  return {
    uploadId,
    url: `https://api.cloudinary.com/v1_1/${cloud_name}/image/upload`,
    fields: { ...params, api_key, signature: cloudinary.utils.api_sign_request(params, api_secret) },
  };
}

/** Every workspace's uploads are under this. */
const UPLOADS_FOLDER = "admuse/";

const storedPage = z.object({
  resources: z.array(z.object({ public_id: z.string(), created_at: z.coerce.date() })),
  next_cursor: z.string().optional(),
});

export type StoredUpload = { publicId: string; resourceType: ResourceType; createdAt: Date };

/** One page of the private uploads of one type, whoever they belong to. Only for the sweep. Spends one Admin API call. */
export async function storedUploads(resourceType: ResourceType, cursor?: string, prefix = UPLOADS_FOLDER): Promise<{ uploads: StoredUpload[]; next?: string }> {
  const page: unknown = await withTimeout(
    cloudinary.api.resources({ ...credentials(), resource_type: resourceType, type: "authenticated", prefix, max_results: 500, next_cursor: cursor }),
  );
  const { resources, next_cursor } = storedPage.parse(page);
  return { uploads: resources.map(({ public_id, created_at }) => ({ publicId: public_id, resourceType, createdAt: created_at })), next: next_cursor };
}

/** providerAssetId is Cloudinary's own id. Saving it saves a lookup for every ad made from the photo. */
export type UploadedPhoto = { publicId: string; providerAssetId?: string; width: number; height: number; format: string };

const resource = z.object({
  asset_id: z.string().min(1),
  public_id: z.string(),
  resource_type: z.literal("image"),
  type: z.literal("authenticated"),
  format: z.enum(UPLOAD_FORMATS),
  bytes: z.number().int().positive().max(UPLOAD_MAX_BYTES),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  tags: z.array(z.string()),
});

/**
 * Asks Cloudinary for the photo uploaded to this workspace. Null when there is none or
 * it isn't an acceptable private image of theirs. Throws when Cloudinary can't
 * be asked, which is not the same answer.
 */
export async function findUpload(workspaceId: WorkspaceId, uploadId: string): Promise<UploadedPhoto | null> {
  const publicId = productPublicId(workspaceId, uploadId);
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
  const { public_id, asset_id, width, height, format, tags } = parsed.data;
  if (public_id !== publicId || !tags.includes(ownerOf(workspaceId).tag)) return null;
  return { publicId, providerAssetId: asset_id, width, height, format };
}
