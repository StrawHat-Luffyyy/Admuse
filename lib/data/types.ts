// The shapes the studio UI renders. Components import these types and nothing
// else from lib/data, so the data source behind lib/data/studio.ts can change
// (sample store today, Prisma later) without touching a component.

import type { AspectRatio } from "@/lib/aspect";

export type { AspectRatio };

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
  /** One download URL per size. Set once the variation succeeded. */
  downloads?: Record<AspectRatio, string>;
  /** A short reason, shown when the variation failed. */
  error?: string;
  /** The variation an edit started from. */
  parentId?: string;
};

export type MessageRole = "user" | "assistant";

export type Message = {
  id: string;
  role: MessageRole;
  text: string;
  /** ISO 8601. */
  createdAt: string;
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

export type Chat = ChatSummary & {
  product: ImageRef;
  selectedVariationId: string | null;
  messages: Message[];
};

export type Usage = {
  /** Generations used this calendar month (UTC). */
  used: number;
  limit: number;
  /** Variations per request on the user's plan. */
  maxVariations: number;
};

export type ComposerMode = "generate" | "edit";
