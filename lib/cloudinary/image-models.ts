// The models that can make an ad from a product photo. IMAGE_MODEL picks one.
// All of them are Cloudinary edit models, take a reference image and accept the
// same request, so switching needs no other change.
export const IMAGE_MODELS = [
  "gpt-image-2.6-flare-edit",
  "gpt-image-2.6-sunburst-edit",
  "nano-banana-2.1-edit",
  "nano-banana-2-lite-edit",
  "nano-banana-3-edit",
  "flux-2-pro-edit",
] as const;

export type ImageModel = (typeof IMAGE_MODELS)[number];

const DEFAULT_MODEL: ImageModel = "gpt-image-2.6-flare-edit";

export function imageModel(): ImageModel {
  const name = process.env.IMAGE_MODEL;
  if (!name) return DEFAULT_MODEL;
  const model = IMAGE_MODELS.find((known) => known === name);
  if (!model) throw new Error(`IMAGE_MODEL must be one of: ${IMAGE_MODELS.join(", ")}.`);
  return model;
}
