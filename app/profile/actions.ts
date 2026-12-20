"use server";

import { setTimeout as sleep } from "node:timers/promises";
import { auth, clerkClient, reverificationError } from "@clerk/nextjs/server";
import { refresh } from "next/cache";
import { after } from "next/server";
import { z } from "zod";
import { deletionSteps, type Step, StillWorking, TeamsChanged } from "@/lib/account/delete";
import { requireWorkspace } from "@/lib/auth";
import { emptyWorkspace } from "@/lib/deletion";
import { openWorkspace } from "@/lib/workspace";

/** A session token works for up to a minute after its user is gone. */
const TOKEN_OUTLIVES_USER_MS = 70_000;

const input = z.object({ typed: z.literal("DELETE"), teams: z.array(z.string().max(100)).max(500) });

/** What is true when it stopped after this step. */
const STOPPED: Record<Step | "nothing", string> = {
  nothing: "That didn't go through, and nothing was deleted. Try again.",
  checked: "We couldn't end your plan, and nothing was deleted. Try again.",
  billing: "Any paid plan has ended, but your account is still here. A team may be partly deleted. Try again to finish.",
  teams: "Any paid plan has ended, but your account is still here. Some of your images may be gone. Try again to finish.",
  data: "Your images and chats are gone, but your account isn't closed yet. Try again to finish.",
  account: "Your account is gone.",
};

/** Cloudinary rejects with plain objects. A signed URL in a message opens a private image, so none is logged. */
function messageOf(error: unknown): string {
  const { message, error: inner } = (error ?? {}) as { message?: string; error?: { message?: string } };
  return (message ?? inner?.message ?? "unknown error").replace(/https?:\S+/g, "(url)");
}

/**
 * Deletes the signed in person, whichever team they have open. teams: the ids of
 * the teams the page said would go with them. Clerk asks them to prove who they
 * are first, unless they did in the last 10 minutes.
 */
export async function deleteAccountAction(typed: string, teams: string[]) {
  const { userId } = await requireWorkspace();
  const parsed = input.safeParse({ typed, teams });
  if (!parsed.success) return { error: "Type DELETE to confirm." };
  const { has } = await auth();
  if (!has({ reverification: "strict" })) return reverificationError("strict");

  let last: Step | "nothing" = "nothing";
  try {
    for await (const step of deletionSteps(await clerkClient(), userId, parsed.data.teams)) last = step;
  } catch (error) {
    if (error instanceof StillWorking) return { error: "An ad is still being made. Try again in a few minutes." };
    if (error instanceof TeamsChanged) return { error: "Your teams have changed. Reload the page to see what would be deleted." };
    console.error(`An account deletion stopped after "${last}": ${messageOf(error)}`);
    refresh();
    return { error: STOPPED[last] };
  }

  // Another tab could still have saved something with its old token.
  after(async () => {
    await sleep(TOKEN_OUTLIVES_USER_MS);
    await emptyWorkspace(openWorkspace({ userId }).workspaceId).catch((error: unknown) =>
      console.error(`The last cleanup of a deleted account failed: ${messageOf(error)}`),
    );
  });
  return { deleted: true as const };
}
