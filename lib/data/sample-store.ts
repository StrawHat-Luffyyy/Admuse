// shortcut: an in-memory store of sample chats, until Prisma lands. Only
// lib/data/studio.ts may import this file. Kept on globalThis so dev hot
// reload keeps what you added; a server restart reseeds it.

import { SAMPLE_USER_ID, SEED_VERSION, seedChats, type StoredChat } from "@/lib/data/sample-data";

type Store = { version: number; chats: StoredChat[]; seeded: Set<string> };

const globalStore = globalThis as unknown as { admuseSample?: Store };

/**
 * Every chat in the store. The first time a signed in user shows up they get
 * their own copy of the sample chats, so each real account has something to
 * open. The chat seeded for "user_other" is never copied: it proves ownership.
 */
export function sampleChats(userId: string): StoredChat[] {
  if (globalStore.admuseSample?.version !== SEED_VERSION) {
    globalStore.admuseSample = { version: SEED_VERSION, chats: seedChats(new Date()), seeded: new Set([SAMPLE_USER_ID]) };
  }
  const store = globalStore.admuseSample;
  if (!store.seeded.has(userId)) {
    store.seeded.add(userId);
    const copies = seedChats(new Date())
      .filter((chat) => chat.userId === SAMPLE_USER_ID)
      .map((chat) => ({ ...chat, userId }));
    store.chats.push(...copies);
  }
  return store.chats;
}
