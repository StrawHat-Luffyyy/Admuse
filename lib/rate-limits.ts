// How often each thing may be asked for (plan 14). lib/data/rate-limits.ts counts.

const HOUR = 3_600;
const DAY = 24 * HOUR;

export const RATE_LIMITS = {
  /** Per person: new chats, prompts, retries, 16:9, 9:16 and upscales. Each can cost several of Cloudinary's hourly calls. */
  prompts: { max: 40, seconds: HOUR },
  /** Per person: places to upload a photo to. */
  uploads: { max: 40, seconds: DAY },
  /** Per Free workspace: images queued. Refused ads are refunded, so credits alone don't stop someone from repeating them. */
  "free-own": { max: 10, seconds: DAY },
  /** All Free workspaces together: images queued. See freeImagesPerDay(). */
  "free-all": { max: 50, seconds: DAY },
  /** Per job: looks for a late picture. Every open tab polls, and one look is enough for all of them. */
  settle: { max: 1, seconds: 30 },
} as const;

export type RateRule = keyof typeof RATE_LIMITS;

/** What Free may cost in a day, whoever asks. 0 stops Free. FREE_IMAGES_PER_DAY fits it to the Cloudinary plan. */
export function freeImagesPerDay(): number {
  const set = process.env.FREE_IMAGES_PER_DAY?.trim();
  return set && /^\d{1,6}$/.test(set) ? Number(set) : RATE_LIMITS["free-all"].max;
}
