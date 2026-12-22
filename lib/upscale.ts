// How large Upscale makes a picture. The studio shows this size before the press, and
// lib/cloudinary/effects.ts asks for the same one.

type Size = { width: number; height: number };

/** A square ad becomes 4096 x 4096, and a wide one 3840 x 2160, which is 4K. Never more than 4 times each side. */
export function upscaledSize({ width, height }: Size): Size {
  const longest = width > height ? 3840 : 4096;
  const scale = Math.min(4, longest / Math.max(width, height));
  return { width: Math.floor(width * scale), height: Math.floor(height * scale) };
}
