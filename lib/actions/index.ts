// The prompt pills. Each one maps to what it costs, how many images it makes and
// what Cloudinary is sent. The queue, the runner and the server action read this.

import { plainWords, thingToRemove } from "@/lib/actions/effect-text";
import { adPrompt, editPrompt, VARIATIONS_PER_PROMPT } from "@/lib/ad-prompt";

export const PILL_ACTIONS = ["generate", "edit", "background", "remove"] as const;

export type PillAction = (typeof PILL_ACTIONS)[number];

type ActionSpec = {
  /** Generations each image uses. */
  cost: number;
  /** Images per prompt. */
  images: number;
  /** What the job sends, from the user's words. Empty when they hold nothing usable. */
  prompt: (text: string, slot: number) => string;
};

export const ACTIONS: Record<PillAction, ActionSpec> = {
  generate: { cost: 1, images: VARIATIONS_PER_PROMPT, prompt: adPrompt },
  edit: { cost: 1, images: 1, prompt: editPrompt },
  background: { cost: 1, images: 1, prompt: plainWords },
  remove: { cost: 1, images: 1, prompt: thingToRemove },
};

/** The 16:9 fill. It isn't a pill: it adds no message, and each ad gets one. */
export const FILL_COST = 1;

/** Everything the queue can run. */
export type JobAction = PillAction | "fill";

export function isPillAction(action: string): action is PillAction {
  return (PILL_ACTIONS as readonly string[]).includes(action);
}
