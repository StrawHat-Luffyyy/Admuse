import "server-only";
import { createClerkClient } from "@clerk/nextjs/server";
import { cacheLife } from "next/cache";
import { withTimeout } from "@/lib/cloudinary/client";

// The names shown beside a team's prompts. Clerk owns names, so they are read
// when shown and never saved.

const TIMEOUT_MS = 3_000;
/** The most people Clerk returns at once. */
const MAX_PEOPLE = 500;

async function namesOf(userIds: string[]): Promise<Record<string, string>> {
  "use cache";
  cacheLife("minutes");
  // Not clerkClient(): it reads the request's headers, which a cached function can't.
  const clerk = createClerkClient({ secretKey: process.env.CLERK_SECRET_KEY });
  const { data } = await withTimeout(clerk.users.getUserList({ userId: userIds, limit: MAX_PEOPLE }), TIMEOUT_MS);
  return Object.fromEntries(data.map((user) => [user.id, user.fullName ?? user.username ?? "Teammate"]));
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
    console.error(`Sender names couldn't be read: ${error instanceof Error ? error.message : "unknown error"}`);
    for (const id of others) names[id] = "Teammate";
  }
  return names;
}
