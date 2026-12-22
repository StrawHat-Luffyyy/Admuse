import { createHash, timingSafeEqual } from "node:crypto";
import { clerkClient } from "@clerk/nextjs/server";
import { needsAttention, sweep } from "@/lib/jobs/sweep";
import { reasonOf } from "@/lib/log";

// The daily cleanup. Vercel calls it on the schedule in vercel.json and sends
// CRON_SECRET as a bearer token. A timer has no user, so this is the one route
// that checks the secret instead of requireWorkspace(), and proxy.ts lets it
// through. It answers with counts and the names of failed
// parts only. 500 means somebody has to look: .github/workflows/daily-check.yml calls
// it too, and GitHub emails when it isn't a 200.

export const maxDuration = 300;

/** Hashed first, because the comparison needs equal lengths and may not reveal the secret's. No secret set: nobody gets in. */
function isTimer(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const digest = (text: string) => createHash("sha256").update(text).digest();
  return timingSafeEqual(digest(request.headers.get("authorization") ?? ""), digest(`Bearer ${secret}`));
}

export async function GET(request: Request) {
  if (!isTimer(request)) return Response.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const swept = await sweep(await clerkClient());
    return Response.json(swept, { status: needsAttention(swept) ? 500 : 200, headers: { "cache-control": "no-store" } });
  } catch (error) {
    console.error(`The sweep stopped: ${reasonOf(error)}`);
    return Response.json({ error: "The sweep stopped early" }, { status: 500 });
  }
}
