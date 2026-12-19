// The studio's data interface. Every function takes the caller's userId first
// and only ever sees that user's rows: not yours and not found both return
// null or false. Pages, actions and components use these signatures and the
// types in lib/data/types.ts, never the tables.
//
// Reads call connection() first: the Prisma runtime calls crypto.randomUUID()
// per query, which Cache Components refuses while prerendering.
//
// UI ids: a variation's id is its Generation id. The chat's selected asset and
// an edit's parent are Assets, found through their generationId.

import { connection } from "next/server";
import { z } from "zod";
import { db } from "@/prisma/db";
import { VARIATIONS_PER_PROMPT } from "@/lib/ad-prompt";
import { ASPECT_RATIOS, type AspectRatio } from "@/lib/aspect";
import { isCloudinaryPublicId, signedImageUrl } from "@/lib/cloudinary/delivery";
import type { UploadedPhoto } from "@/lib/cloudinary/uploads";
import { isUniqueViolation, queueAds, wasSubmitted } from "@/lib/data/generations";
import { isSamplePublicId, SAMPLE_PRODUCT, sampleSrc } from "@/lib/data/sample-images";
import type { Chat, ChatSummary, ImageRef, Message, Usage, Variation } from "@/lib/data/types";

type AssetRow = { id: string; kind: string; publicId: string; format: string; width: number; height: number; generationId: string | null };

const uuid = z.uuid();

/** Ids from the URL or a form. Anything that isn't a UUID can't be a row, so it reads as missing. */
function isId(value: string | undefined): value is string {
  return value !== undefined && uuid.safeParse(value).success;
}

// The longest side to deliver, at twice the size it is shown.
const THUMBNAIL = 160;
const IN_CHAT = 800;
const FULL = 1600;

function imageOf(asset: AssetRow, alt: string, maxSize: number): ImageRef {
  if (isCloudinaryPublicId(asset.publicId)) {
    return { src: signedImageUrl(asset.publicId, maxSize), alt, width: asset.width, height: asset.height };
  }
  if (!isSamplePublicId(asset.publicId)) throw new Error("This asset's public id isn't one this app delivers.");
  return { src: sampleSrc(asset.publicId, asset.format), alt, width: asset.width, height: asset.height, sample: true };
}

/** shortcut: every size points at the original file, until Cloudinary signs a crop URL per size. */
function downloadsFor(image: ImageRef): Record<AspectRatio, string> {
  return Object.fromEntries(ASPECT_RATIOS.map((ratio) => [ratio, image.src])) as Record<AspectRatio, string>;
}

function productImage(product: AssetRow | undefined, title: string, maxSize: number): ImageRef {
  return product ? imageOf(product, `Product photo for ${title}`, maxSize) : SAMPLE_PRODUCT;
}

export async function listChats(userId: string): Promise<ChatSummary[]> {
  await connection();
  const chats = await db.orm.public.Chat.where({ userId })
    .select("id", "title", "updatedAt")
    .include("assets", (assets) =>
      assets.where({ kind: "product" }).select("id", "kind", "publicId", "format", "width", "height", "generationId").limit(1),
    )
    .orderBy((c) => c.updatedAt.desc())
    .all();

  return chats.map((chat) => ({
    id: chat.id,
    title: chat.title,
    thumbnail: productImage(chat.assets[0], chat.title, THUMBNAIL),
    updatedAt: chat.updatedAt,
  }));
}

export async function getChat(userId: string, chatId: string): Promise<Chat | null> {
  await connection();
  if (!isId(chatId)) return null;

  const chat = await db.orm.public.Chat.where({ id: chatId, userId }).first();
  if (!chat) return null;

  const [messages, assets, generations] = await Promise.all([
    db.orm.public.Message.where({ chatId, userId }).orderBy((m) => m.seq.asc()).all(),
    db.orm.public.Asset.where({ chatId, userId }).all(),
    db.orm.public.Generation.where({ chatId, userId })
      .select("id", "messageId", "slot", "action", "sourceAssetId", "status", "error", "createdAt")
      .orderBy((g) => g.createdAt.asc())
      .all(),
  ]);

  const title = chat.title;
  const product = assets.find((asset) => asset.kind === "product");
  const assetById = new Map(assets.map((asset) => [asset.id, asset]));
  const resultByGeneration = new Map(assets.filter((a) => a.generationId).map((asset) => [asset.generationId!, asset]));

  function variationsFor(messageId: string): Variation[] {
    // The newest attempt in each slot wins, so a retry replaces a failed one.
    const latestBySlot = new Map<number, (typeof generations)[number]>();
    for (const generation of generations) {
      if (generation.messageId === messageId) latestBySlot.set(generation.slot, generation);
    }
    return [...latestBySlot.entries()]
      .sort(([a], [b]) => a - b)
      .map(([slot, generation]) => {
        const variation: Variation = { id: generation.id, status: generation.status };
        const result = resultByGeneration.get(generation.id);
        if (generation.status === "succeeded" && result) {
          variation.image = imageOf(result, `Ad concept ${slot + 1} for ${title}`, FULL);
          variation.downloads = downloadsFor(variation.image);
        }
        if (generation.status === "failed") variation.error = generation.error ?? "This one didn't come through.";
        if (generation.action !== "generate") {
          const parentGeneration = assetById.get(generation.sourceAssetId)?.generationId;
          if (parentGeneration) variation.parentId = parentGeneration;
        }
        return variation;
      });
  }

  const selected = chat.selectedAssetId ? assetById.get(chat.selectedAssetId) : undefined;

  return {
    id: chat.id,
    title: chat.title,
    thumbnail: productImage(product, title, THUMBNAIL),
    product: productImage(product, title, IN_CHAT),
    updatedAt: chat.updatedAt,
    selectedVariationId: selected?.generationId ?? null,
    messages: messages.map(
      (message): Message => ({
        id: message.id,
        role: message.role,
        text: message.text,
        createdAt: message.createdAt,
        variations: message.role === "assistant" ? variationsFor(message.id) : [],
      }),
    ),
  };
}

export async function getUsage(userId: string): Promise<Usage> {
  await connection();
  const periodStart = `${new Date().toISOString().slice(0, 7)}-01`;
  const period = await db.orm.public.UsagePeriod.where({ userId, periodStart }).select("used").first();
  // shortcut: a Pro limit until lib/entitlements.ts reads the plan from Clerk Billing.
  return { used: period?.used ?? 0, limit: 200, variations: VARIATIONS_PER_PROMPT };
}

/** True whatever state the ads under it are in. */
const REPLY = "Two ads from your product photo.";

function titleFrom(prompt: string): string {
  const words = prompt.trim().split(/\s+/).slice(0, 4).join(" ");
  return words.length > 32 ? `${words.slice(0, 31)}…` : words;
}

/** What was saved, and the queued jobs the caller must now run. A repeat has none. */
type Saved = { chatId: string; jobIds: string[] };

/**
 * Starts a chat from a prompt and a photo that findUpload() confirmed: the user
 * row (first write only), the chat, its product asset, its first two messages
 * and their queued ads, in one transaction. A repeat with the same photo
 * returns the chat it already made.
 */
export async function createChat(userId: string, input: { prompt: string; photo: UploadedPhoto; submitId: string }): Promise<Saved> {
  try {
    return await saveChat(userId, input);
  } catch (error) {
    if (!isUniqueViolation(error)) throw error;
    const existing = await db.orm.public.Asset.where({ userId, publicId: input.photo.publicId }).select("chatId").first();
    if (!existing) throw error;
    return { chatId: existing.chatId, jobIds: [] };
  }
}

async function saveChat(userId: string, { prompt, photo, submitId }: { prompt: string; photo: UploadedPhoto; submitId: string }): Promise<Saved> {
  return db.transaction(async (tx) => {
    await tx.execute(tx.raw.sql`INSERT INTO "User" ("id") VALUES (${userId}) ON CONFLICT ("id") DO NOTHING`.affectedCount().build());
    const chat = await tx.orm.public.Chat.select("id").create({ userId, title: titleFrom(prompt) });
    const product = await tx.orm.public.Asset.select("id").create({ chatId: chat.id, userId, kind: "product", ...photo });
    await tx.orm.public.Message.create({ chatId: chat.id, userId, seq: 1, role: "user", text: prompt, action: "generate" });
    const reply = await tx.orm.public.Message.select("id").create({ chatId: chat.id, userId, seq: 2, role: "assistant", text: REPLY });
    const jobIds = await queueAds(tx, { userId, chatId: chat.id, messageId: reply.id, productId: product.id, brief: prompt, submitId });
    return { chatId: chat.id, jobIds };
  });
}

type SendInput = { prompt: string; submitId: string };

/** "missing": not the caller's chat. "no-photo": a sample chat, whose photo Cloudinary doesn't hold. */
type SendResult = Saved | "missing" | "no-photo";

async function saveTurn(userId: string, chatId: string, input: SendInput): Promise<SendResult> {
  return db.transaction(async (tx) => {
    const chat = await tx.orm.public.Chat.where({ id: chatId, userId }).select("id").first();
    if (!chat) return "missing";
    const product = await tx.orm.public.Asset.where({ chatId, userId, kind: "product" }).select("id", "publicId").first();
    if (!product || !isCloudinaryPublicId(product.publicId)) return "no-photo";

    const { top } = await tx.orm.public.Message.where({ chatId }).aggregate((a) => ({ top: a.max("seq") }));
    const seq = (top ?? 0) + 1;
    await tx.orm.public.Message.create({ chatId, userId, seq, role: "user", text: input.prompt, action: "generate" });
    const reply = await tx.orm.public.Message.select("id").create({ chatId, userId, seq: seq + 1, role: "assistant", text: REPLY });
    const jobIds = await queueAds(tx, { userId, chatId, messageId: reply.id, productId: product.id, brief: input.prompt, submitId: input.submitId });
    // The database's clock, like the defaults on insert, so chats sort the same way however they changed.
    await tx.execute(
      tx.raw.sql`UPDATE "Chat" SET "updatedAt" = now() WHERE "id" = ${chatId} AND "userId" = ${userId}`.affectedCount().build(),
    );
    return { chatId, jobIds };
  });
}

/** Adds a prompt, its reply and its queued ads. Sending the same submitId again saves nothing new. */
export async function sendMessage(userId: string, chatId: string, input: SendInput): Promise<SendResult> {
  if (!isId(chatId)) return "missing";
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await saveTurn(userId, chatId, input);
    } catch (error) {
      if (!isUniqueViolation(error)) throw error;
      if (await wasSubmitted(userId, chatId, input.submitId)) return { chatId, jobIds: [] };
      // Two sends raced for the same seq. The loser's transaction rolled back, so try once more.
      if (attempt === 2) throw error;
    }
  }
}

/** Picks the variation shown in the preview. Only finished variations of this chat can be picked. */
export async function selectVariation(userId: string, chatId: string, variationId: string): Promise<boolean> {
  if (!isId(chatId) || !isId(variationId)) return false;
  return db.transaction(async (tx) => {
    const asset = await tx.orm.public.Asset.where({ chatId, userId, kind: "variation", generationId: variationId })
      .select("id")
      .first();
    if (!asset) return false;
    const updated = await tx.orm.public.Chat.where({ id: chatId, userId }).select("id").update({ selectedAssetId: asset.id });
    return updated !== null;
  });
}
