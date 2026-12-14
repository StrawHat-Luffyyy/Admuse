/** The ad sizes a user can pick. Shared by the data layer and the UI. */
export const ASPECT_RATIOS = ["1:1", "4:5", "16:9"] as const;

export type AspectRatio = (typeof ASPECT_RATIOS)[number];
