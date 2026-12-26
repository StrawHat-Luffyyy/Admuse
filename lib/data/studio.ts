// The studio's data interface. Every function takes the open workspace first
// and only ever sees that workspace's rows: not yours and not found both return
// null or false. Pages, actions and components use these signatures and the
// types in lib/data/types.ts, never the tables.
//
// Reads call connection() first: the Prisma runtime calls crypto.randomUUID()
// per query, which Cache Components refuses while prerendering.
//
// UI ids: a variation's id is its Generation id. The chat's selected asset and
// an edit's parent are Assets, found through their generationId.

import { cache } from "react";
import { connection } from "next/server";
import { z } from "zod";
import { db } from "@/prisma/db";
import type { ExtraAction, PillAction } from "@/lib/actions";
import { ASPECT_RATIOS, type AspectRatio, FILLS, isFillRatio } from "@/lib/aspect";
import { isCloudinaryPublicId, signedImageUrl } from "@/lib/cloudinary/delivery";
import { fileNameOf, type Frame, frameOf, renderAd } from "@/lib/cloudinary/render";
import type { UploadedPhoto } from "@/lib/cloudinary/uploads";
import { isParentGone, isUniqueViolation, OverLimit, queueJobs, type Spend, tooMany, type TooMany, usedThisMonth, wasSubmitted } from "@/lib/data/generations";
import { isSamplePublicId, SAMPLE_PRODUCT, sampleSrc } from "@/lib/data/sample-images";
import type { Entitlements } from "@/lib/entitlements";
import { standardSize } from "@/lib/plans";
import { upscaledSize } from "@/lib/upscale";
import type { Workspace, WorkspaceId } from "@/lib/workspace";
import type { Chat, ChatHistory, ImageRef, Message, SizeView, UpscaleView, Usage, Variation, Version } from "@/lib/data/types";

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

const NO_REASON = "This one didn't come through.";

/** The newest fill or upscale made from one picture, with its result once it has one. */
type Extra = { job?: { id: string; status: Variation["status"]; error: string | null }; picture?: AssetRow };

/**
 * One ad at every size. With HD each size is cut from the upscaled picture once there
 * is one. Without it that picture waits unused, in case the plan comes back.
 */
function sizesOf(
  ad: AssetRow & { headline: string | null },
  image: ImageRef,
  extraOf: (action: ExtraAction, sourceId: string) => Extra,
  nameFor: (ratio: AspectRatio) => string,
  hd: boolean,
): Record<AspectRatio, SizeView> {
  function sizeOf(ratio: AspectRatio): SizeView {
    const name = nameFor(ratio);
    // Cloudinary doesn't hold the samples, so the page crops them and every size saves the same file.
    if (image.sample) return { status: "ready", image, download: image.src, fileName: `${name}.${ad.format}` };
    const fill = isFillRatio(ratio) ? extraOf(FILLS[ratio], ad.id) : null;
    const source = fill ? fill.picture : ad;
    if (!source) {
      if (!fill?.job) return { status: "missing" };
      const { id, status, error } = fill.job;
      return status === "queued" || status === "running" ? { status, jobId: id } : { status: "failed", error: error ?? NO_REASON };
    }
    const upscale = extraOf("upscale", source.id);
    const { src, download, width, height } = renderAd((hd && upscale.picture) || source, ratio, ad.headline, name, hd ? Infinity : standardSize(ratio));
    const alt = ad.headline ? `${image.alt}, with the headline "${ad.headline}"` : image.alt;
    return {
      status: "ready",
      image: { src, alt, width, height },
      download,
      fileName: `${name}.jpg`,
      upscale: upscaleOf(upscale, { width, height }, frameOf(upscaledSize(source), ratio)),
    };
  }
  return Object.fromEntries(ASPECT_RATIOS.map((ratio) => [ratio, sizeOf(ratio)])) as Record<AspectRatio, SizeView>;
}

function upscaleOf({ job }: Extra, now: Frame, to: Frame): UpscaleView {
  if (!job) return { status: "missing", now, to };
  if (job.status === "succeeded") return { status: "ready", now };
  if (job.status === "failed") return { status: "failed", now, to, error: job.error ?? NO_REASON };
  return { status: job.status, now, jobId: job.id };
}

function productImage(product: AssetRow | undefined, title: string, maxSize: number): ImageRef {
  return product ? imageOf(product, `Product photo for ${title}`, maxSize) : SAMPLE_PRODUCT;
}

/** Chats last changed before this are hidden, never deleted. null: the plan shows every chat. */
function oldestShown(historyDays: number | null): string | null {
  return historyDays === null ? null : new Date(Date.now() - historyDays * 86_400_000).toISOString();
}

/** mayDelete says whether the caller may delete a chat that this person started. */
export async function listChats(workspaceId: WorkspaceId, historyDays: number | null, mayDelete: (starter?: string) => boolean): Promise<ChatHistory> {
  await connection();
  const all = db.orm.public.Chat.where({ workspaceId });
  const oldest = oldestShown(historyDays);
  const hiddenRead = oldest === null ? { count: 0 } : all.where((c) => c.updatedAt.lt(oldest)).aggregate((a) => ({ count: a.count() }));
  const chatsRead = (oldest === null ? all : all.where((c) => c.updatedAt.gte(oldest)))
    .select("id", "title", "updatedAt")
    .include("assets", (assets) =>
      assets.where({ kind: "product" }).select("id", "kind", "publicId", "format", "width", "height", "generationId").limit(1),
    )
    .include("messages", (messages) => messages.where({ seq: 1 }).select("senderId").limit(1))
    .orderBy((c) => c.updatedAt.desc())
    .all();
  const [{ count: hidden }, chats] = await Promise.all([hiddenRead, chatsRead]);

  return {
    hidden,
    chats: chats.map((chat) => ({
      id: chat.id,
      title: chat.title,
      thumbnail: productImage(chat.assets[0], chat.title, THUMBNAIL),
      updatedAt: chat.updatedAt,
      canDelete: mayDelete(chat.messages[0]?.senderId ?? undefined),
    })),
  };
}

type VersionRow = { id: string; kind: string; parentId: string | null; rootId: string | null; generationId: string | null; createdAt: string };

/** Numbers the versions of each ad in the order they finished. Keyed by asset id. */
function versionsOf(assets: VersionRow[]): Map<string, Version> {
  const generationOf = new Map(assets.map((asset) => [asset.id, asset.generationId]));
  const counts = new Map<string, number>();
  const versions = new Map<string, Version>();
  const ads = assets.filter((asset) => asset.kind === "variation");
  // The original finished before anything made from it, so it is always first.
  ads.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
  for (const ad of ads) {
    const rootId = ad.rootId && generationOf.get(ad.rootId);
    if (!ad.rootId || !rootId) continue;
    const number = (counts.get(ad.rootId) ?? 0) + 1;
    counts.set(ad.rootId, number);
    versions.set(ad.id, { rootId, number, from: ad.parentId ? versions.get(ad.parentId)?.number : undefined });
  }
  return versions;
}

/** null: no such chat of the caller's. "hidden": it is theirs, but older than their plan shows. */
export async function getChat(
  workspaceId: WorkspaceId,
  chatId: string,
  { historyDays, hdDownload }: Pick<Entitlements, "historyDays" | "hdDownload">,
): Promise<Chat | "hidden" | null> {
  await connection();
  if (!isId(chatId)) return null;

  const chat = await db.orm.public.Chat.where({ id: chatId, workspaceId }).first();
  if (!chat) return null;
  const oldest = oldestShown(historyDays);
  if (oldest !== null && new Date(chat.updatedAt) < new Date(oldest)) return "hidden";
  const longest = hdDownload ? FULL : standardSize("1:1");

  const [messages, assets, generations] = await Promise.all([
    db.orm.public.Message.where({ chatId, workspaceId }).orderBy((m) => m.seq.asc()).all(),
    db.orm.public.Asset.where({ chatId, workspaceId }).all(),
    db.orm.public.Generation.where({ chatId, workspaceId })
      .select("id", "messageId", "slot", "action", "sourceAssetId", "status", "error", "createdAt")
      .orderBy((g) => g.createdAt.asc())
      .all(),
  ]);

  const title = chat.title;
  const product = assets.find((asset) => asset.kind === "product");
  const assetById = new Map(assets.map((asset) => [asset.id, asset]));
  const versions = versionsOf(assets);
  const resultByGeneration = new Map(assets.filter((a) => a.generationId).map((asset) => [asset.generationId!, asset]));

  // Numbers the ads made from the product, for file names.
  const originals = generations
    .filter((g) => g.action === "generate" && resultByGeneration.has(g.id))
    .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime() || a.slot - b.slot);
  const adNumber = new Map(originals.map((g, i) => [g.id, i + 1]));
  // Generations are oldest first, so the newest of each kind wins.
  const newest = new Map(generations.map((g) => [`${g.action}:${g.sourceAssetId}`, g]));
  function extraOf(action: ExtraAction, sourceId: string): Extra {
    const job = newest.get(`${action}:${sourceId}`);
    return { job, picture: job && resultByGeneration.get(job.id) };
  }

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
          variation.version = versions.get(result.id);
          const name = generation.action === "generate" ? `Ad concept ${slot + 1}` : `Version ${variation.version?.number} of an ad`;
          variation.image = imageOf(result, `${name} for ${title}`, longest);
          variation.headline = result.headline ?? undefined;
          const { rootId, number } = variation.version ?? { rootId: generation.id, number: 1 };
          variation.sizes = sizesOf(
            result,
            variation.image,
            extraOf,
            (ratio) => fileNameOf(title, adNumber.get(rootId) ?? 1, number, ratio),
            hdDownload,
          );
        }
        if (generation.status === "failed") variation.error = generation.error ?? NO_REASON;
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
        senderId: message.senderId ?? undefined,
        createdAt: message.createdAt,
        action: message.action ?? undefined,
        sourceId: (message.sourceAssetId && assetById.get(message.sourceAssetId)?.generationId) || undefined,
        variations: message.role === "assistant" ? variationsFor(message.id) : [],
      }),
    ),
  };
}

/** The header and the page both show this, so one render reads it once. Actions and routes always read it again. */
const usedInRender = cache(usedThisMonth);

export async function getUsage(workspaceId: WorkspaceId, limit: number): Promise<Usage> {
  await connection();
  const used = await usedInRender(workspaceId);
  return { used, limit, left: Math.max(0, limit - used) };
}

const AMOUNT = ["No ads", "One ad", "Two ads", "Three ads", "Four ads"];

/** True whatever state the ads under it are in. */
function replyTo(action: PillAction, images: number): string {
  return action === "generate" ? `${AMOUNT[images] ?? `${images} ads`} from your product photo.` : EDIT_REPLY[action];
}

const EDIT_REPLY: Record<Exclude<PillAction, "generate">, string> = {
  edit: "A new version with your edit.",
  background: "A new version with a new background.",
  remove: "A new version without it.",
};

function titleFrom(prompt: string): string {
  const words = prompt.trim().split(/\s+/).slice(0, 4).join(" ");
  return words.length > 32 ? `${words.slice(0, 31)}…` : words;
}

/** What was saved, and the queued jobs the caller must now run. A repeat has none. */
type Saved = { chatId: string; jobIds: string[] };

/**
 * Starts a chat from a prompt and a photo that findUpload() confirmed: the workspace
 * row (first write only), the chat, its product asset, its first two messages
 * and their queued ads, charged, in one transaction. A repeat with the same photo
 * returns the chat it already made.
 */
export async function createChat(workspace: Workspace, input: NewChat): Promise<Saved | TooMany> {
  try {
    return await saveChat(workspace, input);
  } catch (error) {
    if (error instanceof OverLimit) return tooMany(error, workspace.workspaceId, input.allowance);
    if (!isUniqueViolation(error)) throw error;
    const existing = await db.orm.public.Asset.where({ workspaceId: workspace.workspaceId, publicId: input.photo.publicId }).select("chatId").first();
    if (!existing) throw error;
    return { chatId: existing.chatId, jobIds: [] };
  }
}

type NewChat = { prompt: string; photo: UploadedPhoto; submitId: string } & Spend;

async function saveChat({ workspaceId, userId }: Workspace, { prompt, photo, submitId, images, allowance }: NewChat): Promise<Saved> {
  return db.transaction(async (tx) => {
    await tx.execute(tx.raw.sql`INSERT INTO "Workspace" ("id") VALUES (${workspaceId}) ON CONFLICT ("id") DO NOTHING`.affectedCount().build());
    const chat = await tx.orm.public.Chat.select("id").create({ workspaceId, title: titleFrom(prompt) });
    const product = await tx.orm.public.Asset.select("id").create({ chatId: chat.id, workspaceId, kind: "product", ...photo });
    await tx.orm.public.Message.create({ chatId: chat.id, workspaceId, seq: 1, role: "user", senderId: userId, text: prompt, action: "generate" });
    const reply = await tx.orm.public.Message.select("id").create({ chatId: chat.id, workspaceId, seq: 2, role: "assistant", text: replyTo("generate", images) });
    const jobIds = await queueJobs(tx, {
      workspaceId,
      chatId: chat.id,
      messageId: reply.id,
      action: "generate",
      sourceAssetId: product.id,
      text: prompt,
      submitId,
      images,
      allowance,
    });
    return { chatId: chat.id, jobIds };
  });
}

/** An edit names the version it starts from, as the variation id the user saw. */
type SendInput = { prompt: string; submitId: string } & Spend & ({ action: "generate" } | { action: Exclude<PillAction, "generate">; sourceId: string });

/**
 * "missing": not the caller's chat. "no-source": no finished ad of this chat to
 * edit. "no-photo": a sample chat, whose images Cloudinary doesn't hold.
 * TooMany: the month has no room for it, or Free has none left today.
 */
type SendResult = Saved | TooMany | "missing" | "no-source" | "no-photo";

async function saveTurn({ workspaceId, userId }: Workspace, chatId: string, input: SendInput): Promise<SendResult> {
  return db.transaction(async (tx) => {
    const chat = await tx.orm.public.Chat.where({ id: chatId, workspaceId }).select("id").first();
    if (!chat) return "missing";
    const { action } = input;
    const images = action === "generate" ? input.images : 1;
    const ads = tx.orm.public.Asset.where({ chatId, workspaceId });
    const found = action === "generate" ? ads.where({ kind: "product" }) : ads.where({ kind: "variation", generationId: input.sourceId });
    const source = await found.select("id", "publicId").first();
    // Every chat has a product photo, so without one the chat was deleted since the read above.
    if (!source) return action === "generate" ? "missing" : "no-source";
    if (!isCloudinaryPublicId(source.publicId)) return "no-photo";

    const { top } = await tx.orm.public.Message.where({ chatId }).aggregate((a) => ({ top: a.max("seq") }));
    const seq = (top ?? 0) + 1;
    await tx.orm.public.Message.create({ chatId, workspaceId, seq,
      role: "user",
      senderId: userId,
      text: input.prompt,
      action,
      sourceAssetId: action === "generate" ? null : source.id,
    });
    const reply = await tx.orm.public.Message.select("id").create({ chatId, workspaceId, seq: seq + 1, role: "assistant", text: replyTo(action, images) });
    const jobIds = await queueJobs(tx, {
      workspaceId,
      chatId,
      messageId: reply.id,
      action,
      sourceAssetId: source.id,
      text: input.prompt,
      submitId: input.submitId,
      images,
      allowance: input.allowance,
    });
    // The database's clock, like the defaults on insert, so chats sort the same way however they changed.
    await tx.execute(
      tx.raw.sql`UPDATE "Chat" SET "updatedAt" = now() WHERE "id" = ${chatId} AND "workspaceId" = ${workspaceId}`.affectedCount().build(),
    );
    return { chatId, jobIds };
  });
}

/** The most people in a team (Clerk's max_allowed_memberships). */
const SEND_ATTEMPTS = 5;

/** Adds a prompt, its reply and its queued images. Sending the same submitId again saves nothing new. */
export async function sendMessage(workspace: Workspace, chatId: string, input: SendInput): Promise<SendResult> {
  if (!isId(chatId)) return "missing";
  if (input.action !== "generate" && !isId(input.sourceId)) return "no-source";
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await saveTurn(workspace, chatId, input);
    } catch (error) {
      if (error instanceof OverLimit) return tooMany(error, workspace.workspaceId, input.allowance);
      if (isParentGone(error)) return "missing";
      if (!isUniqueViolation(error)) throw error;
      if (await wasSubmitted(workspace.workspaceId, chatId, input.submitId)) return { chatId, jobIds: [] };
      // Sends raced for the same seq. A loser's transaction rolled back, so try again. One always
      // wins, so a whole team sending at once gets through.
      if (attempt === SEND_ATTEMPTS) throw error;
    }
  }
}

/** Sets or clears (null) an ad's headline. The text must come from lib/headline.ts. False when the ad isn't the caller's. */
export async function saveHeadline(workspaceId: WorkspaceId, chatId: string, variationId: string, headline: string | null): Promise<boolean> {
  if (!isId(chatId) || !isId(variationId)) return false;
  const updated = await db.orm.public.Asset.where({ chatId, workspaceId, kind: "variation", generationId: variationId }).select("id").update({ headline });
  return updated !== null;
}

/** Picks the variation shown in the preview. Only finished variations of this chat can be picked. */
export async function selectVariation(workspaceId: WorkspaceId, chatId: string, variationId: string): Promise<boolean> {
  if (!isId(chatId) || !isId(variationId)) return false;
  return db.transaction(async (tx) => {
    const asset = await tx.orm.public.Asset.where({ chatId, workspaceId, kind: "variation", generationId: variationId })
      .select("id")
      .first();
    if (!asset) return false;
    const updated = await tx.orm.public.Chat.where({ id: chatId, workspaceId }).select("id").update({ selectedAssetId: asset.id });
    return updated !== null;
  });
}
