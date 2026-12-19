/** Ads made for each prompt. */
export const VARIATIONS_PER_PROMPT = 2;

// One hint per slot, so the variations differ in more than chance.
const COMPOSITIONS = [
  "Composition: a close hero shot with the product large and centered.",
  "Composition: a wider scene that shows the product in a setting that suits it.",
];

/** What the model is sent: the user's brief plus the rules that keep the product recognizable. */
export function adPrompt(brief: string, slot: number): string {
  return [
    "Create a polished product advertisement photo of the product in [1].",
    "Keep the product's shape, proportions, colors, label and printed text exactly as they are in [1].",
    "Don't add other text, logos or watermarks unless the brief asks for them.",
    COMPOSITIONS[slot % COMPOSITIONS.length],
    `Brief: ${brief}`,
  ].join("\n");
}
