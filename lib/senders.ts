import "server-only";
import { createClerkClient } from "@clerk/nextjs/server";
import { withTimeout } from "@/lib/cloudinary/client";
import { reasonOf } from "@/lib/log";

// The names shown beside a team's prompts. Clerk owns names, so they are read
// when shown and never saved.

const TIMEOUT_MS = 3_000;
/** The most people Clerk returns at once. */
const MAX_PEOPLE = 500;
/** How long a looked-up name is reused, per server instance. */
const NAME_TTL_MS = 5 * 60 * 1_000;

// A plain per-instance cache of id -> name. It is deliberately not a "use cache"
// function: Next compiles those into server references with a stable action id,
// and its action handler runs them on a bare POST without the page's session, so
// a "use cache" lookup of other people's names is reachable unauthenticated. A
// normal function reading this Map has no such reference (plan 21).
const nameCache = new Map<string, { at: number; name: string }>();

async function namesOf(userIds: string[]): Promise<Record<string, string>> {
  const now = Date.now();
  const found: Record<string, string> = {};
  const misses: string[] = [];
  for (const id of userIds) {
    const hit = nameCache.get(id);
    if (hit && now - hit.at <= NAME_TTL_MS) found[id] = hit.name;
    else misses.push(id);
  }
  if (misses.length === 0) return found;
  // App-level read, so a bare client with the secret, not clerkClient().
  const clerk = createClerkClient({ secretKey: process.env.CLERK_SECRET_KEY });
  const { data } = await withTimeout(clerk.users.getUserList({ userId: misses, limit: MAX_PEOPLE }), TIMEOUT_MS);
  for (const user of data) {
    const name = user.fullName ?? user.username ?? "Teammate";
    nameCache.set(user.id, { at: now, name });
    found[user.id] = name;
  }
  return found;
}

/**
 * A name for each person who wrote a prompt, "You" for the caller. Only pass ids
 * from a chat the caller may see. Never throws: a chat without names still works.
 */
export async function senderNames(senderIds: string[], you: string): Promise<Record<string, string>> {
  const others = [...new Set(senderIds)].filter((id) => id !== you).sort().slice(0, MAX_PEOPLE);
  const names: Record<string, string> = { [you]: "You" };
  if (others.length === 0) return names;
  try {
    const found = await namesOf(others);
    // Clerk no longer knows people who deleted their account.
    for (const id of others) names[id] = found[id] ?? "Former member";
  } catch (error) {
    console.error(`Sender names couldn't be read: ${reasonOf(error)}`);
    for (const id of others) names[id] = "Teammate";
  }
  return names;
}
