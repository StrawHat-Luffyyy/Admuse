// The prompt pills. Each one maps to what it costs and what Cloudinary is sent. The queue, the runner and the server action read this.

import { plainWords, thingToRemove } from "@/lib/actions/effect-text";
import { adPrompt, editPrompt } from "@/lib/ad-prompt";

export const PILL_ACTIONS = ["generate", "edit", "background", "remove"] as const;

export type PillAction = (typeof PILL_ACTIONS)[number];

type ActionSpec = {
  /** Generations each image uses. */
  cost: number;
  /** What the job sends, from the user's words. Empty when they hold nothing usable. */
  prompt: (text: string, slot: number) => string;
};

export const ACTIONS: Record<PillAction, ActionSpec> = {
  generate: { cost: 1, prompt: adPrompt },
  edit: { cost: 1, prompt: editPrompt },
  background: { cost: 1, prompt: plainWords },
  remove: { cost: 1, prompt: thingToRemove },
};

/**
 * What else each picture can get, once, and what it costs: an ad its 16:9 and 9:16
 * fills, and an ad or a fill its upscale. They aren't pills: they add no message, and their result stays
 * hidden under the picture it was made from.
 */
export const EXTRAS = { fill: 1, fill_tall: 1, upscale: 1 } as const;

export type ExtraAction = keyof typeof EXTRAS;

/** Everything the queue can run. */
export type JobAction = PillAction | ExtraAction;

export function isExtraAction(action: string): action is ExtraAction {
  return Object.hasOwn(EXTRAS, action);
}

export function isPillAction(action: string): action is PillAction {
  return (PILL_ACTIONS as readonly string[]).includes(action);
}
