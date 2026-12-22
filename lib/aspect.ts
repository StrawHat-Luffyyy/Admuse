/** The ad sizes a user can pick. Shared by the data layer and the UI. */
export const ASPECT_RATIOS = ["1:1", "4:5", "16:9"] as const;

export type AspectRatio = (typeof ASPECT_RATIOS)[number];

/** The sizes AI has to paint more of the ad for, and the job that makes each. The others are cut from the ad for free. */
export const FILLS = { "16:9": "fill", "9:16": "fill_tall" } as const;

export type FillRatio = keyof typeof FILLS;

export function isFillRatio(ratio: string): ratio is FillRatio {
  return Object.hasOwn(FILLS, ratio);
}
