import { connection } from "next/server";

/**
 * The signed in user's id. Goes on the first line of every page, layout,
 * route handler and server action.
 *
 * shortcut: sample user until Clerk lands. That plan replaces only this body
 * (Clerk's `auth()`, redirecting to /sign-in when there is no session).
 */
export async function requireUserId(): Promise<string> {
  // Wait for a real request, as reading the session will, so nothing that
  // depends on the user is prerendered at build time.
  await connection();
  return "user_sample";
}
