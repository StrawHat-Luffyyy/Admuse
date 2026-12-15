// The studio's data interface. Every function takes the caller's userId first
// and only ever sees that user's rows: not yours and not found both return
// null. The database plan rewrites these bodies with Prisma and keeps the
// signatures, so pages, actions and components stay as they are.

import { randomUUID } from "node:crypto";
import { SAMPLE_PRODUCT, type StoredChat } from "@/lib/data/sample-data";
import { sampleChats } from "@/lib/data/sample-store";
import type { Chat, ChatSummary, ComposerMode, Message, Usage, Variation } from "@/lib/data/types";

function owned(userId: string, chatId: string): StoredChat | undefined {
  return sampleChats(userId).find((chat) => chat.id === chatId && chat.userId === userId);
}

/** Strips the owner and copies, so callers can't change the store by accident. */
function toChat(stored: StoredChat): Chat {
  const chat: Chat & { userId?: string } = structuredClone(stored);
  delete chat.userId;
  return chat;
}

export async function listChats(userId: string): Promise<ChatSummary[]> {
  return sampleChats(userId)
    .filter((chat) => chat.userId === userId)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .map(({ id, title, thumbnail, updatedAt }) => ({ id, title, thumbnail, updatedAt }));
}

export async function getChat(userId: string, chatId: string): Promise<Chat | null> {
  const chat = owned(userId, chatId);
  return chat ? toChat(chat) : null;
}

export async function getUsage(userId: string): Promise<Usage> {
  // shortcut: a Pro sample user. Comes from lib/entitlements.ts and the
  // Generation ledger once billing lands.
  void userId;
  return { used: 12, limit: 200, maxVariations: 4 };
}

function queued(count: number, parentId?: string): Variation[] {
  return Array.from({ length: count }, () => ({ id: randomUUID(), status: "queued" as const, parentId }));
}

function reply(count: number, mode: ComposerMode): string {
  if (mode === "edit") return "Editing that one. It's queued.";
  return `Queued ${count} concepts. They start as soon as generation is connected.`;
}

function titleFrom(prompt: string): string {
  const words = prompt.trim().split(/\s+/).slice(0, 4).join(" ");
  return words.length > 32 ? `${words.slice(0, 31)}…` : words;
}

/**
 * Starts a chat from a prompt. Nothing is generated yet: the reply's
 * variations stay queued until the jobs plan connects a provider.
 */
export async function createChat(userId: string, input: { prompt: string }): Promise<string> {
  const now = new Date().toISOString();
  const { maxVariations } = await getUsage(userId);
  const id = randomUUID();
  const messages: Message[] = [
    { id: randomUUID(), role: "user", text: input.prompt, createdAt: now, variations: [] },
    { id: randomUUID(), role: "assistant", text: reply(maxVariations, "generate"), createdAt: now, variations: queued(maxVariations) },
  ];
  sampleChats(userId).push({
    userId,
    id,
    title: titleFrom(input.prompt),
    thumbnail: SAMPLE_PRODUCT,
    product: SAMPLE_PRODUCT,
    updatedAt: now,
    selectedVariationId: null,
    messages,
  });
  return id;
}

/** Adds a prompt and its queued reply. Returns false when the chat isn't the caller's. */
export async function sendMessage(
  userId: string,
  chatId: string,
  input: { prompt: string; mode: ComposerMode; parentId?: string },
): Promise<boolean> {
  const chat = owned(userId, chatId);
  if (!chat) return false;

  // An edit needs a finished variation of this chat to start from.
  if (input.mode === "edit") {
    const parent = chat.messages.flatMap((m) => m.variations).find((v) => v.id === input.parentId);
    if (!parent || parent.status !== "succeeded") return false;
  }

  const { maxVariations } = await getUsage(userId);
  const count = input.mode === "edit" ? 1 : maxVariations;
  const now = new Date().toISOString();
  chat.messages.push(
    { id: randomUUID(), role: "user", text: input.prompt, createdAt: now, variations: [] },
    {
      id: randomUUID(),
      role: "assistant",
      text: reply(count, input.mode),
      createdAt: now,
      variations: queued(count, input.mode === "edit" ? input.parentId : undefined),
    },
  );
  chat.updatedAt = now;
  return true;
}

/** Picks the variation shown in the preview. Only finished ones can be picked. */
export async function selectVariation(userId: string, chatId: string, variationId: string): Promise<boolean> {
  const chat = owned(userId, chatId);
  const variation = chat?.messages.flatMap((m) => m.variations).find((v) => v.id === variationId);
  if (!chat || variation?.status !== "succeeded") return false;
  chat.selectedVariationId = variationId;
  return true;
}
