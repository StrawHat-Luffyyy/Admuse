# 21 · Security audit (hostile pass)

Status: done

<!-- review → approved → done, or dropped. Only the user approves. -->

**Request:** A hands-on security audit, acting as an attacker against the running app (dev and a production build), looking for anything that could cause a major takeover or serious loss, then fixing every critical and high finding at its cause. Follows the 2026-12-22 audit (plan 19), which closed M2, M3, M5, M6, L1, L3 and L4.

## Goal

A signed-out visitor, one user against another, and a team member against an admin can reach only their own data and spend only their own credits. No endpoint returns other people's data without a session.

## What was attacked

The app was run as a production build (`next start`) and hit with hostile requests, not only read. Test users were the project's own (`admuse-tester` / Ada, Pro; `admuse-newcomer` / Nia, Free) and made-up workspaces. Nothing paid was started; credit behaviour was proven against the database with the `check:` scripts.

- **Access.** Cross-workspace reads of chats, ads and the per-message / per-job poll routes, as a visitor, as Nia against Ada and the team, and as Ada against another workspace. `proxy.ts` bypass by path tricks, the `next-action` header, and spoofed `x-clerk-auth-*` / `x-middleware-subrequest` / `x-matched-path` headers. Server-action auth and CSRF (cross-origin and missing-origin POSTs).
- **Money.** Double-spend, races, retries, refund abuse, faking a plan, a personal plan unlocking a team, and rate-limit / daily-cap bypass (via `check:credits` and `check:limits`).
- **Server references.** Every server action and `"use cache"` function in the build's reference manifest, invoked directly with no session.
- **Secrets and supply chain.** Client bundles and source maps, git history, and `npm audit`.

## The finding

**H1 — Unauthenticated server-reference invocation of `"use cache"` functions.** Next compiles a `"use cache"` function into a server reference with a stable action id and lists it in `server-reference-manifest.json`. The Server Action handler runs it on a bare `POST` with a matching `Origin`, with no session and no workspace check — the page's `requireWorkspace()` never runs, because it is on the page, not inside the cached function. Two cached functions were exposed:

- `lib/senders.ts` `namesOf(userIds)` (action id began `c0aef445…`, on the chat page). A `POST` with an attacker-chosen id array returned the Clerk display name of every id that exists and omitted the rest — a name-and-existence oracle for any Clerk user id, unauthenticated, unscoped and unmetered, also driving Clerk's `getUserList` with up to 500 attacker-chosen ids. This breaks the rule that a team's names are shown only to its members. **Severity: High** (unauthenticated disclosure of other users' names; ids are high-entropy, so no mass enumeration).
- `lib/billing.ts` `cachedPlanIds()` (action id began `80495ff7…`, on the pricing page). A `POST` returned the Clerk plan ids (`cplan_…`), which are not otherwise in the client bundle. **Severity: Low** (internal identifiers, no attack by themselves).

Proof (production build, no cookie):

```
POST /studio/<any-uuid>   Next-Action: c0aef445…   body [["user_<ada>","user_<bogus>"]]
  → 200  {"user_<ada>":"Ada Tester"}        # bogus id absent → oracle
POST /pricing             Next-Action: 80495ff7…   body []
  → 200  {"pro":"cplan_…","team":"cplan_…"}
```

## The fix

`"use cache"` treats its output as shareable cache data, so it is the wrong tool for access-controlled data. Both functions were changed from a `"use cache"` directive to a plain per-instance in-memory cache (a module value for the plan ids, a `Map` of id → name for the names), keeping the same cross-request reuse (an hour, five minutes) without minting a server reference. The exported `planIds()` and `senderNames()` keep their signatures, so callers are unchanged. Both are already called behind a `<Suspense>` boundary, so the static shell is unaffected.

After the fix the two action ids are gone from the manifest, and the same `POST`s return `409 "Server Action unavailable."`.

## Other findings (not fixed)

- **Security headers (Low, hardening).** `next.config.ts` sets CSP `frame-ancestors 'none'`, `nosniff` and a referrer policy, but no `Strict-Transport-Security` and no `X-Frame-Options`. `frame-ancestors` already blocks framing in modern browsers; HSTS and `X-Frame-Options` are belt-and-braces. Left for the user to decide.

## Found safe (attacked, held)

- **Cross-workspace access.** Every query in `lib/data/` and `lib/account/` filters by the session's `workspaceId`; the id comes only from Clerk's `auth()`, never the client, and `WorkspaceId` is branded. Pages, the two poll routes and the server actions all returned not-found / "not available" across tenants, as a visitor, as Nia and as Ada. The unscoped queries are sweep-only or run after an owner check in the same transaction.
- **proxy.ts and header spoofing.** Path tricks, the `next-action` header, and spoofed `x-clerk-auth-*` / `x-middleware-subrequest` / `x-matched-path` headers all redirected to sign-in or were ignored. Clerk's session headers are signed, so they can't be forged without the secret.
- **CSRF.** Cross-origin and missing-origin server-action POSTs were rejected (500, Next's origin check).
- **Role and plan gating.** `mayDelete` is `isAdmin || workspaceId === userId || starter === userId`, all server-derived, so a non-admin member can delete only their own chats. `entitlementsOf` checks scoped `user:pro` / `org:team`; an open team without `org:team` is `unpaid-team` with 0 generations, so a personal Pro plan can't unlock a team.
- **Money.** `check:credits` and `check:limits` both pass: the conditional charge, idempotency keys, forward-only status, refund-on-failure, daily caps and rate limits hold under concurrent requests.
- **The sweep.** `/api/cron/sweep` refuses every request without the right `CRON_SECRET` bearer (401), and is GET-only.
- **Secrets and supply chain.** `.env` was never committed; no live secret or source map is in the client bundle; `npm audit` is clean (including `--omit=dev`).

## Not tested

- Live paid image generation, edits, effects, fills and upscales (budget). Cloudinary transform injection via prompts, headlines, Remove/Background text and file names was reviewed in code (`lib/headline.ts`, `lib/actions/effect-text.ts`, `lib/cloudinary/render.ts`) and the existing `check:render` / `check:uploads` cover it, but was not re-run live this pass.
- Upload signature forgery/replay was reviewed in code (the server signs the path from the session and rebuilds it on confirm), not re-exploited live.
- A live team-chat render of `senderNames` after the fix (needs a multi-member team view); the change is internal, signature-preserved, and passes lint, types and build.

## Result

H1 fixed on `fix/cached-fn-exposure`, one commit. The Low plan-id leak is fixed by the same change. The security-header hardening is listed for the user.

## What we learned

- A `"use cache"` function is a network-reachable endpoint. Next gives it a stable action id and runs it on a bare POST with no session, so it must never fetch access-controlled data, even when it is unexported and wrapped by an authed function. Keeping it unexported (as the Next auth guide suggests) stops your own code from passing the wrong id; it does not stop an attacker invoking the reference. Cache such data with a plain in-memory cache or `unstable_cache`, not a cache directive.
- The CSRF origin check only stops a browser riding a victim's cookie; it does not stop a direct unauthenticated request, so it is not an access control.
