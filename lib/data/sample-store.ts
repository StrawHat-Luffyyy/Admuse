// shortcut: an in-memory store of sample chats, until Prisma lands. Only
// lib/data/studio.ts may import this file. Kept on globalThis so dev hot
// reload keeps what you added; a server restart reseeds it.

import { SEED_VERSION, seedChats, type StoredChat } from "@/lib/data/sample-data";

const globalStore = globalThis as unknown as { admuseSample?: { version: number; chats: StoredChat[] } };

export function sampleChats(): StoredChat[] {
  if (globalStore.admuseSample?.version !== SEED_VERSION) {
    globalStore.admuseSample = { version: SEED_VERSION, chats: seedChats(new Date()) };
  }
  return globalStore.admuseSample.chats;
}
