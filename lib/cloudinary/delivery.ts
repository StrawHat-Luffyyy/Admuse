import "server-only";
import { cloudinary, credentials } from "@/lib/cloudinary/client";

/** Public ids this app stored in Cloudinary. */
export function isCloudinaryPublicId(publicId: string): boolean {
  return publicId.startsWith("admuse/") || publicId.startsWith("generations/");
}

/** A signed URL for a private image. The signature covers the transformation, so the browser can't ask for another one. */
export function signedUrl(publicId: string, transformation?: string): string {
  return cloudinary.url(publicId, {
    ...credentials(),
    secure: true,
    type: "authenticated",
    sign_url: true,
    force_version: false,
    urlAnalytics: false,
    ...(transformation && { raw_transformation: transformation }),
  });
}

/** No larger than maxSize on either side. */
export function signedImageUrl(publicId: string, maxSize: number): string {
  return signedUrl(publicId, `c_limit,h_${maxSize},w_${maxSize}/f_auto,q_auto`);
}

/** A signed URL for the stored file itself. Only for Cloudinary to read back, never for the browser. */
export function originalImageUrl(publicId: string): string {
  return signedUrl(publicId);
}
