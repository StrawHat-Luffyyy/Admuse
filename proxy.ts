import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";

// The optimistic gate: signed out visitors go to /sign-in from every page
// except these. requireUserId() in lib/auth.ts is still the real check.
const isPublic = createRouteMatcher(["/sign-in(.*)", "/sign-up(.*)", "/pricing(.*)"]);
const isAuthPage = createRouteMatcher(["/sign-in(.*)", "/sign-up(.*)"]);

export default clerkMiddleware(async (auth, request) => {
  if (isAuthPage(request)) {
    const { userId } = await auth();
    if (userId) return NextResponse.redirect(new URL("/studio", request.url));
    return;
  }
  if (!isPublic(request)) await auth.protect();
});

export const config = {
  matcher: [
    // Skip Next.js internals and static files, unless found in search params
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    // Always run for API routes
    "/(api|trpc)(.*)",
  ],
};
