import "server-only";
import { cloudinary, credentials } from "@/lib/cloudinary/client";

/** Public ids this app stored in Cloudinary. */
export function isCloudinaryPublicId(publicId: string): boolean {
  return publicId.startsWith("admuse/") || publicId.startsWith("generations/");
}

/**
 * A signed URL for a private image, no larger than maxSize on either side. The
 * signature covers the transformation, so the browser can't ask for another one.
 */
export function signedImageUrl(publicId: string, maxSize: number): string {
  return cloudinary.url(publicId, {
    ...credentials(),
    secure: true,
    type: "authenticated",
    sign_url: true,
    force_version: false,
    urlAnalytics: false,
    transformation: [{ width: maxSize, height: maxSize, crop: "limit" }, { quality: "auto", fetch_format: "auto" }],
  });
}

/** A signed URL for the stored file itself. Only for Cloudinary to read back, never for the browser. */
export function originalImageUrl(publicId: string): string {
  return cloudinary.url(publicId, {
    ...credentials(),
    secure: true,
    type: "authenticated",
    sign_url: true,
    force_version: false,
    urlAnalytics: false,
  });
}
