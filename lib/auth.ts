import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";

/**
 * The signed in user's Clerk id. Goes on the first line of every page, layout,
 * route handler and server action. proxy.ts only guards navigation; this is
 * the real check, because server actions are public endpoints.
 */
export async function requireUserId(): Promise<string> {
  // auth() reads the request, so nothing that depends on the user is
  // prerendered at build time.
  const { userId } = await auth();
  if (!userId) redirect("/sign-in");
  return userId;
}
