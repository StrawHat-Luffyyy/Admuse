import { createHash, timingSafeEqual } from "node:crypto";
import { sweep } from "@/lib/jobs/sweep";
import { reasonOf } from "@/lib/log";

// The daily cleanup. Vercel calls it on the schedule in vercel.json and sends
// CRON_SECRET as a bearer token. A timer has no user, so this is the one route
// that checks the secret instead of requireWorkspace(), and proxy.ts lets it
// through. It answers with counts only.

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
    return Response.json(await sweep(), { headers: { "cache-control": "no-store" } });
  } catch (error) {
    console.error(`The sweep stopped: ${reasonOf(error)}`);
    return Response.json({ error: "The sweep stopped early" }, { status: 500 });
  }
}
