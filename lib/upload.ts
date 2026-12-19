// The product photo's rules and shapes, shared by the browser and the server.

import type { ActionState } from "@/lib/action-state";

export const UPLOAD_TYPES = ["image/jpeg", "image/png", "image/webp"];
/** The same three, as Cloudinary names them. */
export const UPLOAD_FORMATS = ["jpg", "png", "webp"] as const;
export const UPLOAD_MAX_BYTES = 10 * 1024 * 1024;

/** Where and how the browser may send one photo. The server chose and signed every field. */
export type SignedUpload = {
  uploadId: string;
  url: string;
  fields: Record<string, string>;
};

export type SignUpload = () => Promise<SignedUpload | Required<ActionState>>;
