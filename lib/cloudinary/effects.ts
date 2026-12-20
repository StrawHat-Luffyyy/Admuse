import "server-only";
import { cloudinary, credentials, withTimeout } from "@/lib/cloudinary/client";
import { originalImageUrl } from "@/lib/cloudinary/delivery";
import { GenerationRefused, resultPublicId } from "@/lib/cloudinary/generate";
import { ownerOf } from "@/lib/cloudinary/owner";
import type { WorkspaceId } from "@/lib/workspace";

// Background and Remove: Cloudinary's own AI effects. The source is uploaded
// again through the effect, so the effect runs once and its result is stored as
// a new private image at generations/<generationId>. It is never public.

const EFFECT_TIMEOUT_MS = 100_000;

export type EffectName = "background" | "remove";

/** The text must come from lib/actions/effect-text.ts: it becomes part of a transformation. */
function effectOf(name: EffectName, text: string): string {
  if (!text || /[^\p{L}\p{M}\p{N}' -]/u.test(text)) throw new GenerationRefused(400, "the effect text isn't plain words");
  return name === "background" ? `gen_background_replace:prompt_${text}` : `gen_remove:prompt_${text};multiple_true;remove-shadow_true`;
}

/** Answers that don't say whether the effect ran: too slow, still working, or busy. */
const UNKNOWN = [408, 420, 423, 499];

/**
 * Runs one effect and waits for it. Never call it twice for one generation: a
 * second run is a second bill. claimResult() then finds what it stored.
 */
export async function runEffect(input: {
  workspaceId: WorkspaceId;
  generationId: string;
  sourcePublicId: string;
  effect: EffectName;
  text: string;
}): Promise<void> {
  const effect = effectOf(input.effect, input.text);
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
        transformation: [{ effect }, { quality: "auto:best" }],
      }),
      EFFECT_TIMEOUT_MS,
    );
  } catch (error) {
    const { http_code: status, message: raw } = (error ?? {}) as { http_code?: number; message?: string };
    // Cloudinary repeats the source's signed URL, which opens a private image for good. Keep it out of logs.
    const message = raw?.replace(/https?:\S+/g, "(url)");
    if (status && status >= 400 && status < 500 && !UNKNOWN.includes(status)) throw new GenerationRefused(status, message ?? "no reason given");
    throw new Error(`Cloudinary didn't confirm the effect (${status ?? "no status"}): ${message ?? "unknown error"}`);
  }
}
