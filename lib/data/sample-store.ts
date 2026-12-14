// shortcut: an in-memory store of sample chats, until Prisma lands. Only
// lib/data/studio.ts may import this file. Kept on globalThis so dev hot
// reload keeps what you added; a server restart reseeds it.

import { seedChats, type StoredChat } from "@/lib/data/sample-data";

const globalStore = globalThis as unknown as { admuseSampleChats?: StoredChat[] };

export function sampleChats(): StoredChat[] {
  globalStore.admuseSampleChats ??= seedChats(new Date());
  return globalStore.admuseSampleChats;
}
