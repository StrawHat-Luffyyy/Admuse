// What each plan costs and includes. The pricing page is drawn from these
// numbers and lib/entitlements.ts enforces the same ones, so the two can't disagree.

import type { AspectRatio } from "@/lib/aspect";

export type PlanKey = "free" | "pro" | "team";

export type Plan = {
  key: PlanKey;
  name: string;
  /** US dollars a month. */
  price: number;
  /** Images made by AI per UTC calendar month, shared by everyone in the workspace. */
  generations: number;
  /** Ads made for each prompt. */
  variations: number;
  /** Ads at the full size they were made. Without it they stop at standardSize(). */
  hdDownload: boolean;
  /** How far back the chat list goes. null means every chat. */
  historyDays: number | null;
  people: number;
};

/**
 * The longest side in pixels, on screen and downloaded, of an ad on a plan without HD.
 * 9:16 gets more, because 540 x 960 is the least TikTok takes. It has as many pixels as 720 x 720.
 */
export function standardSize(ratio: AspectRatio): number {
  return ratio === "9:16" ? 960 : 720;
}

export const PLANS = {
  free: { key: "free", name: "Free", price: 0, generations: 10, variations: 2, hdDownload: false, historyDays: 30, people: 1 },
  pro: { key: "pro", name: "Pro", price: 19, generations: 200, variations: 4, hdDownload: true, historyDays: null, people: 1 },
  team: { key: "team", name: "Team", price: 49, generations: 600, variations: 4, hdDownload: true, historyDays: null, people: 5 },
} as const satisfies Record<PlanKey, Plan>;
