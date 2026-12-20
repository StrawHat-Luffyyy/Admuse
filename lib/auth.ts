import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { openWorkspace, type Workspace } from "@/lib/workspace";

/**
 * The open workspace, or null when signed out. Only for public pages that show
 * a little more to signed in visitors. Everything else uses requireWorkspace().
 */
export async function getWorkspace(): Promise<Workspace | null> {
  // auth() reads the request, so nothing that depends on the user is
  // prerendered at build time.
  const { userId, orgId } = await auth();
  return userId ? openWorkspace({ userId, orgId }) : null;
}

/**
 * The signed in user and the workspace they have open. Goes on the first line
 * of every page, layout, route handler and server action. proxy.ts only guards
 * navigation; this is the real check, because server actions are public
 * endpoints. Clerk puts the open team in the session only while the user is a
 * member of it.
 */
export async function requireWorkspace(): Promise<Workspace> {
  const workspace = await getWorkspace();
  if (!workspace) redirect("/sign-in");
  return workspace;
}
