// Development data: gives one Clerk user the sample chats.
//
//   npx tsx prisma/seed.ts <clerkUserId>
//
// It also creates one chat for "user_other", which proves ownership: opening it
// as anyone else must look like a missing chat. A user who already has chats is
// skipped, so running it twice changes nothing. Each user is written in one
// transaction. The ledger stays consistent: every job has a charge, the failed
// one a refund, and UsagePeriod.used matches per month.

import { randomUUID } from "node:crypto";
import { db } from "./db";
import { OTHER_USER_ID, otherUserChat, sampleChats, type SampleChat, type SampleImage } from "./seed-data";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

const GIVE_UP_AFTER_MS = 90_000;

function monthStart(iso: string): string {
  return `${iso.slice(0, 7)}-01`;
}

function plusMs(iso: string, ms: number): string {
  return new Date(new Date(iso).getTime() + ms).toISOString();
}

function samplePublicId(userId: string, assetKey: string, image: SampleImage): string {
  return `sample/${userId}/${assetKey}/${image.file}`;
}

async function insertChat(tx: Tx, userId: string, chat: SampleChat, usage: Map<string, number>) {
  const firstAt = chat.messages[0]!.at;
  const lastAt = chat.messages[chat.messages.length - 1]!.at;
  const chatId = randomUUID();

  await tx.orm.public.Chat.create({ id: chatId, workspaceId: userId, title: chat.title, createdAt: firstAt, updatedAt: lastAt });

  const productId = randomUUID();
  await tx.orm.public.Asset.create({
    id: productId,
    chatId,
    workspaceId: userId,
    kind: "product",
    publicId: samplePublicId(userId, `${chat.key}-product`, chat.product),
    width: chat.product.width,
    height: chat.product.height,
    format: chat.product.format,
    createdAt: firstAt,
  });

  const assetIdByKey = new Map<string, string>();
  let prompt = "";
  let seq = 0;

  for (const message of chat.messages) {
    seq += 1;
    const messageId = randomUUID();

    if (message.role === "user") {
      prompt = message.text;
      await tx.orm.public.Message.create({
        id: messageId,
        chatId,
        workspaceId: userId,
        seq,
        role: "user",
        senderId: userId,
        text: message.text,
        action: "generate",
        createdAt: message.at,
      });
      continue;
    }

    await tx.orm.public.Message.create({ id: messageId, chatId, workspaceId: userId, seq, role: "assistant", text: message.text, createdAt: message.at });

    for (const [slot, variation] of (message.variations ?? []).entries()) {
      const generationId = randomUUID();
      const periodStart = monthStart(message.at);
      const done = variation.status === "succeeded" || variation.status === "failed";

      await tx.orm.public.Generation.create({
        id: generationId,
        workspaceId: userId,
        chatId,
        messageId,
        slot,
        action: "generate",
        sourceAssetId: productId,
        prompt,
        cost: 1,
        periodStart,
        status: variation.status,
        idempotencyKey: `seed:${userId}:${variation.key}`,
        error: variation.status === "failed" ? variation.error : null,
        deadlineAt: plusMs(message.at, GIVE_UP_AFTER_MS),
        createdAt: message.at,
        startedAt: variation.status === "queued" ? null : message.at,
        finishedAt: done ? message.at : null,
      });

      await tx.orm.public.CreditEntry.create({ workspaceId: userId, periodStart, delta: 1, kind: "charge", generationId, createdAt: message.at });
      usage.set(periodStart, (usage.get(periodStart) ?? 0) + 1);

      if (variation.status === "failed") {
        await tx.orm.public.CreditEntry.create({
          workspaceId: userId,
          periodStart,
          delta: -1,
          kind: "refund",
          generationId,
          reason: variation.error,
          createdAt: message.at,
        });
        usage.set(periodStart, usage.get(periodStart)! - 1);
      }

      if (variation.status === "succeeded") {
        const assetId = randomUUID();
        await tx.orm.public.Asset.create({
          id: assetId,
          chatId,
          workspaceId: userId,
          kind: "variation",
          parentId: productId,
          rootId: assetId,
          generationId,
          publicId: samplePublicId(userId, variation.key, variation.image),
          width: variation.image.width,
          height: variation.image.height,
          format: variation.image.format,
          createdAt: message.at,
        });
        assetIdByKey.set(variation.key, assetId);
      }
    }
  }

  const selectedAssetId = chat.selected ? assetIdByKey.get(chat.selected) : undefined;
  if (selectedAssetId) {
    await tx.orm.public.Chat.where({ id: chatId, workspaceId: userId }).update({ selectedAssetId });
  }
}

async function seedUser(userId: string, chats: SampleChat[]): Promise<boolean> {
  const existing = await db.orm.public.Chat.where({ workspaceId: userId }).select("id").first();
  if (existing) return false;

  await db.transaction(async (tx) => {
    await tx.execute(tx.raw.sql`INSERT INTO "Workspace" ("id") VALUES (${userId}) ON CONFLICT ("id") DO NOTHING`.affectedCount().build());

    const usage = new Map<string, number>();
    for (const chat of chats) await insertChat(tx, userId, chat, usage);

    for (const [periodStart, used] of usage) {
      await tx.orm.public.UsagePeriod.create({ workspaceId: userId, periodStart, used });
    }
  });
  return true;
}

async function main() {
  const userId = process.argv[2];
  if (!userId || !/^user_[A-Za-z0-9]+$/.test(userId)) {
    console.error("Usage: npx tsx prisma/seed.ts <clerkUserId>   (a Clerk id such as user_3N…)");
    process.exitCode = 1;
    return;
  }
  if (userId === OTHER_USER_ID) {
    console.error(`${OTHER_USER_ID} is the ownership fixture. Seed a real Clerk user id.`);
    process.exitCode = 1;
    return;
  }

  const seeded = await seedUser(userId, sampleChats(new Date()));
  console.log(seeded ? `Seeded the sample chats for ${userId}.` : `${userId} already has chats. Nothing changed.`);

  const otherSeeded = await seedUser(OTHER_USER_ID, [otherUserChat]);
  console.log(otherSeeded ? `Seeded the ownership fixture for ${OTHER_USER_ID}.` : `${OTHER_USER_ID} already exists. Nothing changed.`);
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => db.close());
