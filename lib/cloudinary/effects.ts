import "server-only";
import type { TransformationOptions } from "cloudinary";
import type { FillRatio } from "@/lib/aspect";
import { cloudinary, credentials, withTimeout } from "@/lib/cloudinary/client";
import { originalImageUrl } from "@/lib/cloudinary/delivery";
import { GenerationRefused, resultPublicId } from "@/lib/cloudinary/generate";
import { ownerOf } from "@/lib/cloudinary/owner";
import { reasonOf } from "@/lib/log";
import { upscaledSize } from "@/lib/upscale";
import type { WorkspaceId } from "@/lib/workspace";

// Background, Remove, the 16:9 and 9:16 fills and Upscale: Cloudinary's own AI effects. The source is uploaded
// again through the effect, so the effect runs once and its result is stored as
// a new private image at generations/<generationId>-<code>. It is never public.

const EFFECT_TIMEOUT_MS = 100_000;

export type EffectName = "background" | "remove";

/** The text must come from lib/actions/effect-text.ts: it becomes part of a transformation. */
function effectOf(name: EffectName, text: string): string {
  if (!text || /[^\p{L}\p{M}\p{N}' -]/u.test(text)) throw new GenerationRefused(400, "the effect text isn't plain words");
  return name === "background" ? `gen_background_replace:prompt_${text}` : `gen_remove:prompt_${text};multiple_true;remove-shadow_true`;
}

/** Answers that don't say whether the effect ran: too slow, still working, or busy. */
const UNKNOWN = [408, 420, 423, 499];

type Target = { workspaceId: WorkspaceId; generationId: string; sourcePublicId: string };

/** Background or Remove. Never call it twice for one generation: a second run is a second bill. */
export async function runEffect({ effect, text, ...target }: Target & { effect: EffectName; text: string }): Promise<void> {
  await store(target, [{ effect: effectOf(effect, text) }]);
}

/** Extends an ad to 16:9, keeping its height, or to 9:16, keeping its width. Never call it twice for one generation either. */
export async function runFill({ ratio, width, height, ...target }: Target & { ratio: FillRatio; width: number; height: number }): Promise<void> {
  await store(target, [{ aspect_ratio: ratio, background: "gen_fill", crop: "pad", ...(ratio === "16:9" ? { height } : { width }) }]);
}

/** The effect makes 16 times the pixels, and the account takes pictures of up to 25 megapixels. */
const UPSCALE_FROM_PIXELS = 1_500_000;

/**
 * Redraws an ad or one of its fills with more pixels, as large as upscaledSize() says. It
 * always makes each side 4 times longer, so a big source is shrunk first and the result
 * after. Never call it twice for one generation either.
 */
export async function runUpscale({ width, height, ...target }: Target & { width: number; height: number }): Promise<void> {
  const shrink = Math.min(1, Math.sqrt(UPSCALE_FROM_PIXELS / (width * height)));
  const size = upscaledSize({ width, height });
  await store(target, [
    ...(shrink < 1 ? [{ crop: "scale", width: Math.floor(width * shrink) }] : []),
    { effect: "upscale" },
    { crop: "scale", ...size },
  ]);
}

/** Runs the steps in order and waits for them. claimResult() then finds what they stored. */
async function store(input: Target, steps: TransformationOptions[]): Promise<void> {
  try {
    await withTimeout(
      cloudinary.uploader.upload(originalImageUrl(input.sourcePublicId), {
        ...credentials(),
        resource_type: "image",
        type: "authenticated",
        public_id: resultPublicId(input.generationId),
        asset_folder: "generations",
        overwrite: false,
        tags: ownerOf(input.workspaceId).tag,
        // Saved near full quality, because the next edit starts from this file.
        transformation: [...steps, { quality: "auto:best" }],
      }),
      EFFECT_TIMEOUT_MS,
    );
  } catch (error) {
    const { http_code: status } = (error ?? {}) as { http_code?: number };
    // Cloudinary repeats the source's signed URL, which opens a private image for good. reasonOf() keeps it out.
    if (status && status >= 400 && status < 500 && !UNKNOWN.includes(status)) throw new GenerationRefused(status, reasonOf(error));
    throw new Error(`Cloudinary didn't confirm the effect (${status ?? "no status"}): ${reasonOf(error)}`);
  }
}
