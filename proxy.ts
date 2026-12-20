import { clerkMiddleware } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";

// The optimistic gate: signed out visitors go to /sign-in from every page
// except these. requireUserId() in lib/auth.ts is still the real check, in
// every page, layout and server action. A plain prefix check, because Clerk
// deprecated createRouteMatcher in favor of those per-resource checks.
const AUTH_PAGES = ["/sign-in", "/sign-up"];
const PUBLIC_PAGES = [...AUTH_PAGES, "/pricing"];
/** Vercel's timer has no session. The route checks CRON_SECRET itself. Only this exact path. */
const TIMER_ROUTE = "/api/cron/sweep";

function isUnder(pathname: string, bases: string[]): boolean {
  return bases.some((base) => pathname === base || pathname.startsWith(`${base}/`));
}

export default clerkMiddleware(async (auth, request) => {
  const { pathname } = request.nextUrl;
  if (pathname === TIMER_ROUTE) return;
  if (isUnder(pathname, AUTH_PAGES)) {
    const { userId } = await auth();
    if (userId) return NextResponse.redirect(new URL("/studio", request.url));
    return;
  }
  // Server actions skip the gate: a proxy redirect answers the action's POST
  // with a page the client can't read. requireUserId() inside every action
  // redirects in a way the client follows.
  if (request.headers.has("next-action")) return;
  if (!isUnder(pathname, PUBLIC_PAGES)) await auth.protect();
});

export const config = {
  matcher: [
    // Skip Next.js internals and static files, unless found in search params
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    // Always run for API routes
    "/(api|trpc)(.*)",
  ],
};
