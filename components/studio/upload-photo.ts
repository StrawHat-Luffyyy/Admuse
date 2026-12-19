import { z } from "zod";
import type { SignUpload } from "@/lib/upload";

const TIMEOUT_MS = 120_000;
const failed = "The upload didn't finish. Check your connection and try again.";
const refused = "That photo couldn't be used. Try a JPG, PNG or WebP under 10 MB and 25 megapixels.";

/** Sends a photo straight to Cloudinary with fields the server signed. Returns its upload id. */
export async function uploadPhoto(file: File, sign: SignUpload, signal: AbortSignal): Promise<string> {
  const upload = await sign();
  if ("error" in upload) throw new Error(upload.error);

  const body = new FormData();
  for (const [key, value] of Object.entries(upload.fields)) body.set(key, value);
  body.set("file", file);

  let response: Response;
  try {
    response = await fetch(upload.url, { method: "POST", body, signal: AbortSignal.any([signal, AbortSignal.timeout(TIMEOUT_MS)]) });
  } catch {
    throw new Error(failed);
  }
  if (!response.ok) throw new Error(response.status === 400 ? refused : failed);
  // Only a hint: the server asks Cloudinary itself before it saves anything.
  const parsed = z.object({ public_id: z.string() }).safeParse(await response.json().catch(() => null));
  if (!parsed.success) throw new Error(failed);
  return upload.uploadId;
}
