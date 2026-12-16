// shortcut: development images, until the Cloudinary plan delivers real ones.
// Seeded assets have public ids under "sample/", and their pixels are files in
// public/sample/. The last path segment is the file name; the asset's format
// is its extension. Nothing in Cloudinary has these ids.

import type { ImageRef } from "@/lib/data/types";

const SAMPLE_PREFIX = "sample/";

export function isSamplePublicId(publicId: string): boolean {
  return publicId.startsWith(SAMPLE_PREFIX);
}

/** "sample/<owner>/<key>/perfume-ad" with format "webp" is /sample/perfume-ad.webp. */
export function sampleSrc(publicId: string, format: string): string {
  const file = publicId.slice(publicId.lastIndexOf("/") + 1);
  return `/sample/${file}.${format}`;
}

/** New chats show this until uploads reach Cloudinary. It is never stored. */
export const SAMPLE_PRODUCT: ImageRef = {
  src: "/sample/perfume-product.webp",
  alt: "Sample product photo",
  width: 1254,
  height: 1254,
  sample: true,
};
