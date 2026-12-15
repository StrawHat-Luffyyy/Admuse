# 03 · Sign in, sign up and the account menu

Status: done

**Request:** "add sign in and sign up page with Clerk plugin. Build both pages from the attached designs with Clerk 's own components styled with our tokens , with email and password and continue with Google as well as Apple . Send signed out visitors to sign in on every page except pricing , check the user again inside every server action , and add an account menu at the bottom of the sidebar" (images = `prompt-assets/admuse-signin.png`, `prompt-assets/admuse-signup.png`)

## Goal

A visitor who is signed out lands on `/sign-in` from any page except `/pricing`, and can sign in or create an account with email and password, Google or Apple, through Clerk's own `<SignIn />` and `<SignUp />` dressed in our tokens. Once in, the studio shows their own data, keyed by their Clerk user id, and Clerk's account menu sits at the bottom of the chat sidebar and in the header. Every server action checks the user again.

## Out of scope

The `User` table row (no database yet), the Terms checkbox, the profile page, Clerk Billing and plans, `/pricing` itself (only allow-listed), `app/page.tsx`.

## Decisions

- Clerk app: the existing "Muse" dev instance (`app_3NSWbzSbhOjslqGj0FDk5ptzCQo`), with Google and Apple already on (Clerk's shared dev credentials). Phone is turned off for sign-up, sign-in and second factor through the Clerk MCP (dry run first), because the design asks for no phone. The password minimum of 15 characters is left as is. (user's choice)
- Hero photos: cropped from the two design PNGs into `public/auth/`. The caption card is baked into each crop, so the HTML card sits exactly over it, which gives real text to screen readers. (user's choice)
- Terms checkbox: left out until real terms pages exist. (user's choice)
- Header avatar: becomes Clerk's `UserButton`, the same menu as the sidebar. (user's choice)
- Gaps Clerk can't match, not faked: leading mail and lock icons inside inputs, "Remember me" (session length is Clerk's 7-day setting), one "Full name" field (Clerk shows First and Last name), "Confirm password". Clerk supplies the eye toggle and "Forgot password?".
- Phone layout: below `lg` the hero photo is hidden and the form fills the frame.
- Sample data: `sample-store.ts` gives each new user id its own copy of the seed on first read, and the `user_other` chat stays to prove ownership. Without it every real user sees an empty studio until Prisma lands.
- Signed out header: `AppHeader` without the credits pill and account slot.

## Context

Read: `lib/auth.ts`, `app/studio/layout.tsx`, `app/studio/actions.ts`, `components/app-header.tsx`, `components/studio/chat-sidebar.tsx`, `components/studio/chats-drawer.tsx`, `app/globals.css`, `lib/cn.ts`. Package source: `@clerk/nextjs` 7.15.0 types (`index.d.ts`, `removedControlComponents.d.ts` for Core 3's `<Show>`, `types.d.ts` for `dynamic`), `@clerk/react` appearance types (`variables`, `options.elevation`, `socialButtonsVariant`, `cssLayerName`). Next docs: `file-conventions/proxy.md`. Clerk MCP: `list_applications`, `get_instance_config`. Builds on plans 01 and 02. The Clerk skills were not available in this session, so the installed package was the source.

## Design

- **Principle:** two layers of auth. `proxy.ts` is the optimistic gate for navigation, and `requireUserId()` is the real check at every entry point, because server actions are public endpoints.
- **Data:** none. No schema, no migration.
- **Flow:** request → `proxy.ts` `clerkMiddleware`: public route passes, anything else runs `auth.protect()` (pages redirect to `/sign-in`). A signed in visit to `/sign-in` or `/sign-up` goes to `/studio`. Page, layout or action → `requireUserId()` → `auth()` → no user → `redirect("/sign-in")`, else the Clerk id → `lib/data/*` scoped by it. [network call] only inside Clerk's SDK and UI.
- **Invariants:** 1 (ownership keys on the real Clerk id, and `user_other`'s chat still 404s) and 9 (actions keep zod after the user check). 2 to 8 and 10 are untouched.
- **Failure modes:** missing keys → Clerk throws at boot, and `.env.example` names them. Session expires mid-use → the next action hits `requireUserId()`, redirects and writes nothing. Clerk's UI CDN down → auth pages show the frame and headings with an empty form area.
- **Trade-offs:** chose Clerk's prebuilt components themed with `appearance` over a custom form on `useSignIn`, because Clerk owns identity and its flows (verification, reset, OAuth, bot protection) come free; the cost is the gaps above.

## Cost

0 generations, 0 Cloudinary credits.

## Steps

- [x] 1. Write this plan and index it. (check: file exists)
- [x] 2. Clerk config: phone off, dry run then apply. (check: `get_instance_config`)
- [x] 3. `.env`, `.env.example`, `.gitignore`, `ClerkProvider`, `proxy.ts`, `lib/auth.ts`, per-user sample seed. (check: typecheck, signed out `/studio` → `/sign-in`, `/pricing` not redirected)
- [x] 4. Crop the hero photos. (check: view both)
- [x] 5. `lib/clerk-appearance.ts`, `AuthShell`, sign-in and sign-up pages, signed out header. (check: screenshots at 1440 and 390 against the designs)
- [x] 6. `AccountButton` in the header and sidebar, portal fix inside the phone drawer, design-system section. (check: menu opens on desktop and in the drawer, Sign out lands on `/sign-in`)
- [x] 7. Lint, typecheck, build, close out. (check: all pass)

## Files

- Create: `proxy.ts`, `lib/clerk-appearance.ts`, `app/(auth)/layout.tsx`, `app/(auth)/sign-in/[[...sign-in]]/page.tsx`, `app/(auth)/sign-up/[[...sign-up]]/page.tsx`, `components/auth/auth-shell.tsx`, `components/account-button.tsx`, `public/auth/perfume.png`, `public/auth/headphones.png`, `.env.example`
- Change: `app/layout.tsx`, `app/globals.css`, `lib/auth.ts`, `lib/data/sample-store.ts`, `components/app-header.tsx`, `components/studio/chat-sidebar.tsx`, `components/studio/chats-drawer.tsx`, `app/studio/layout.tsx`, `app/design-system/*`, `.gitignore`, `CLAUDE.md`

## Acceptance criteria

- WHEN a signed out visitor opens any page other than `/sign-in`, `/sign-up` or `/pricing` THE APP SHALL redirect them to `/sign-in`.
- WHEN a server action runs without a session THE APP SHALL redirect to `/sign-in` and change no data.
- WHEN a user signs in THE APP SHALL show only their chats, and another user's chat id SHALL look like a missing one.
- THE sign-in and sign-up pages SHALL offer email and password, Google and Apple.
- THE sidebar SHALL end with an account menu that can sign out.

## Verification

- `npm run lint`, `npm run typecheck`, `npm run build`.
- Signed out: `/`, `/studio`, `/studio/<id>`, `/design-system` → `/sign-in`; `/sign-in`, `/sign-up`, `/pricing` are not redirected.
- Principle check: open a chat signed in, sign out in another tab, submit the composer → redirect to sign-in and no new message.
- A Clerk test user signs in with email and password at localhost; the studio shows the seeded chats; `user_other`'s chat id shows the not found content.
- Google and Apple buttons start their OAuth redirect.
- Screenshots at 1440 and 390 of both pages, the sidebar menu and the phone drawer menu.

## Risks and open questions

- Clerk's SignIn may ask for the email first and the password on a second screen.
- Element class overrides depend on Clerk's element keys in this version; check each visually.

## Result

Shipped as planned: themed Clerk `<SignIn />` and `<SignUp />` on `/sign-in` and `/sign-up` (email and password, Google, Apple), `proxy.ts` gating every page but those and `/pricing`, `requireUserId()` on Clerk's `auth()`, and Clerk's `UserButton` in the header and at the bottom of the sidebar (also inside the phone drawer). Differences from the plan:

- No crops: `public/sample/perfume-ad.webp` and `headphone-ad.webp` are the designs' photos without the caption card, so the pages use them and the card is plain HTML.
- `createRouteMatcher` is deprecated in Clerk 7, so `proxy.ts` uses a small prefix check.
- Server action requests (`next-action` header) skip the proxy gate. A proxy redirect answers the action's POST with an HTML page the client can't read, which showed the studio's error panel. `requireUserId()` in the action redirects in a way the client follows.
- Clerk's header stays visible for later steps ("Check your email"). Only the first step's title is blanked through `localization`, because our heading covers it.
- `UserButton` loads client only (`next/dynamic`, `ssr: false`). The static ClerkProvider made it hydrate differently on the server and the client.
- Sign-up shows First and Last name (`showOptionalFields`), the closest Clerk has to "Full name".
- New token `--text-title` (4rem) for the auth headings.

One prompt that would have produced this in one pass: "Add Clerk sign-in and sign-up from the attached designs with themed prebuilt components (email/password, Google, Apple), gate every page but /sign-in, /sign-up and /pricing in proxy.ts while letting server action requests through to requireUserId(), and put a client-only UserButton in the header and at the bottom of the sidebar, portaled inside the phone drawer."

## What we learned

The proxy is a fine gate for page navigations but the wrong place to stop server actions: its redirect becomes an unreadable response for the client, so the action itself must do the check and the redirect. Keeping the root ClerkProvider static preserves Cache Components, at the cost of rendering session-dependent Clerk UI on the client only.
