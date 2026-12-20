import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { type Entitlements, entitlementsOf } from "@/lib/entitlements";
import { openWorkspace, type Workspace } from "@/lib/workspace";

/** The open workspace and what its plan allows, from one read, so a workspace never gets another's plan. */
export type Session = Workspace & {
  entitlements: Entitlements;
  /** Runs the open team. Only for what a page shows: Clerk itself decides who can buy. */
  isAdmin: boolean;
};

/**
 * The open workspace, or null when signed out. Only for public pages that show
 * a little more to signed in visitors. Everything else uses requireWorkspace().
 */
export async function getWorkspace(): Promise<Session | null> {
  // auth() reads the request, so nothing that depends on the user is
  // prerendered at build time.
  const { userId, orgId, orgRole, has } = await auth();
  if (!userId) return null;
  return {
    ...openWorkspace({ userId, orgId }),
    entitlements: entitlementsOf({ orgId, has }),
    isAdmin: orgRole === "org:admin",
  };
}

/**
 * The signed in user, the workspace they have open and its plan. Goes on the
 * first line of every page, layout, route handler and server action. proxy.ts
 * only guards navigation; this is the real check, because server actions are
 * public endpoints. Clerk puts the open team in the session only while the user
 * is a member of it.
 */
export async function requireWorkspace(): Promise<Session> {
  const workspace = await getWorkspace();
  if (!workspace) redirect("/sign-in");
  return workspace;
}
