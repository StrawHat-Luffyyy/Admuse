// How large Upscale makes a picture. The studio shows this size before the press, and
// lib/cloudinary/effects.ts asks for the same one.

type Size = { width: number; height: number };

/** A square ad becomes 4096 x 4096, a 16:9 one 3840 x 2160, which is 4K, and a 9:16 one 2160 x 3840. Never more than 4 times each side. */
export function upscaledSize({ width, height }: Size): Size {
  const longest = width === height ? 4096 : 3840;
  const scale = Math.min(4, longest / Math.max(width, height));
  return { width: Math.floor(width * scale), height: Math.floor(height * scale) };
}
