// The shapes the studio UI renders. Components import these types and nothing
// else from lib/data, so the data source behind lib/data/studio.ts can change
// (sample store today, Prisma later) without touching a component.

import type { PillAction } from "@/lib/actions";
import type { AspectRatio } from "@/lib/aspect";

export type { AspectRatio, PillAction };

export type ImageRef = {
  src: string;
  alt: string;
  width: number;
  height: number;
  /** A stand-in photo, not the user's own. The UI labels it. */
  sample?: boolean;
};

/** queued → running → succeeded or failed, never backwards. */
export type VariationStatus = "queued" | "running" | "succeeded" | "failed";

export type Variation = {
  id: string;
  status: VariationStatus;
  /** Set once the variation succeeded. */
  image?: ImageRef;
  /** Drawn on every size below, but not on image, because edits start from the clean ad. */
  headline?: string;
  /** Set once the variation succeeded. */
  sizes?: Record<AspectRatio, SizeView>;
  /** A short reason, shown when the variation failed. */
  error?: string;
  /** Where this ad sits among the versions of one ad. Set once it succeeded. */
  version?: Version;
};

/** One ad at one size. Only 16:9 and 9:16 can be anything but ready: AI makes each, once, when asked for. */
export type SizeView =
  | { status: "ready"; image: ImageRef; download: string; fileName: string; upscale?: UpscaleView }
  | { status: "missing" }
  | { status: "queued" | "running"; jobId: string }
  | { status: "failed"; error: string };

type Pixels = { width: number; height: number };

/** Whether AI made the picture under one size larger. Not set on sample ads. `now` is what Download saves, `to` what it would save. */
export type UpscaleView = { now: Pixels } & (
  | { status: "missing"; to: Pixels }
  | { status: "queued" | "running"; jobId: string }
  | { status: "failed"; to: Pixels; error: string }
  | { status: "ready" }
);

/** The original ad is number 1. Every edit adds the next number, whichever version it was made from. */
export type Version = {
  /** The original's variation id, the same for all its versions. */
  rootId: string;
  number: number;
  /** The number of the version this was made from. Not set on the original. */
  from?: number;
};

export type MessageRole = "user" | "assistant";

export type Message = {
  id: string;
  role: MessageRole;
  text: string;
  /** The Clerk user who wrote a prompt. Not set on replies. */
  senderId?: string;
  /** ISO 8601. */
  createdAt: string;
  /** What a user message asked for. */
  action?: PillAction;
  /** The variation an edit started from. */
  sourceId?: string;
  /** Empty for user messages. */
  variations: Variation[];
};

export type ChatSummary = {
  id: string;
  title: string;
  thumbnail: ImageRef;
  /** ISO 8601. */
  updatedAt: string;
};

/** A row of the chat list. canDelete is only for showing: the server checks again. */
export type ListedChat = ChatSummary & { canDelete: boolean };

export type Chat = ChatSummary & {
  product: ImageRef;
  selectedVariationId: string | null;
  messages: Message[];
};

export type Usage = {
  /** Generations used this calendar month (UTC). */
  used: number;
  limit: number;
  /** Never below 0, even when a smaller plan took over. */
  left: number;
};

/** What the open workspace's plan still allows. Only for showing: the server checks again on every send. */
export type StudioLimits = {
  /** Generations left this month. 0 hides the prompt field. */
  left: number;
  /** Ads made for each prompt. */
  variations: number;
  /** What to say when none are left. */
  full: string;
  /** Whether a bigger plan helps, and the reader may buy it. */
  canUpgrade: boolean;
  /** Whether the plan includes upscaling. */
  canUpscale: boolean;
};

/** The chats a plan shows, newest first, and how many older ones it hides. */
export type ChatHistory = { chats: ListedChat[]; hidden: number };
