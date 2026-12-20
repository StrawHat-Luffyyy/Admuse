// One hint per slot, so the variations differ in more than chance. The most a plan makes is 4.
const COMPOSITIONS = [
  "Composition: a close hero shot with the product large and centered.",
  "Composition: a wider scene that shows the product in a setting that suits it.",
  "Composition: a flat lay seen from directly above, with a few props around the product.",
  "Composition: a low, dramatic angle with strong directional light and plenty of empty space above the product.",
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

/** An edit of one ad. [1] is the ad and [2] is the product photo, so the product can't drift over many edits. */
export function editPrompt(request: string): string {
  return [
    "Edit the product advertisement photo in [1]. Change only what the request asks for.",
    "Keep the rest of [1] as it is: composition, camera angle, lighting, colors and background.",
    "[2] is the original product photo. Keep the product's shape, proportions, colors, label and printed text exactly as they are there.",
    "Don't add other text, logos or watermarks unless the request asks for them.",
    `Request: ${request}`,
  ].join("\n");
}
