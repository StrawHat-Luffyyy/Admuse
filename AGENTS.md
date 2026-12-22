<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->


# AdMuse

AI product ad studio. A signed in user uploads a product photo, describes the ad, gets 2 to 4 variations from Cloudinary, refines one by chatting, adds a headline, resizes it to square, 4 by 5, 16 by 9 or 9 by 16, and downloads it. Every chat is saved. Free, Pro and Team plans have monthly generation limits.

This file is the project's memory and holds every decision that is still true. Each lasting choice is one line here with its reason, and the full trade off stays in the plan that made it. Plans in `prompts/` are history, and `prompts/README.md` indexes them.

## Brand

- Look. Cream backgrounds, ink type, and yellow only for the main action. The tokens in `app/globals.css` are the source of truth (plan 01), and Tailwind's default color, font, text, radius and shadow scales are switched off, so only token classes exist.
- Voice. Short, plain and confident. Never invent testimonials, logos or usage numbers.

## Commands

```bash
nvm use 24                             # Node 24 (there is no .nvmrc yet), because Prisma 8 wants Node 22.18, 24.11 or 26
npm run dev                            # starts the app on localhost port 3000
npm run lint
npm run typecheck                      # tsc --noEmit
npm run build
npx prisma contract emit               # after any change to the contract
npx prisma migration plan --name <what>   # plan a migration from the contract, then commit it
npx prisma db migrate                  # apply the committed migrations
npx prisma migration status            # check what is applied
npx prisma@prev studio --url "$DATABASE_URL"   # browse the data, from a folder outside the project (Prisma 8 has no Studio)
npx tsx prisma/seed.ts <clerkUserId>   # dev sample chats for one user (skips a user who has chats)
npm run check:db                       # prove the database refuses every forbidden write (rolled back)
npm run check:uploads                  # prove Cloudinary refuses unsigned access and access from another workspace
npm run check:render                   # prove every size, headline and file name renders, privately (free; --out=<folder> saves the pictures)
npm run setup:cloudinary               # create or fix the results upload preset
npm run check:provider -- --yes        # one real, paid image; add --action=background or remove for an effect; without --yes it only explains
npm run check:jobs                     # prove double sends, retries, races and crashes are safe, on the database (free)
powershell -ExecutionPolicy Bypass -File scripts/context-usage.ps1   # how full the latest Claude Code session is (free; -Live keeps watching)
npm run check:credits                  # prove double clicks, retries and races never overcharge, on the database (free)
npm run check:billing                  # prove Clerk sells the plans in lib/plans.ts at the same prices (reads only)
npm run check:limits                   # prove the rate limits and Free's daily caps hold when many requests come at once (free)
npm run check:sweep                    # prove late jobs are settled and refunded once (free)
npm run check:delete                   # prove chats and accounts are deleted whole, and a stopped deletion can be repeated (free, but uses many of Cloudinary's hourly calls)
npm run sweep                          # the daily cleanup: stuck jobs, credit audit, gone owners, unused uploads (deletes for good)
npm run sweep -- --list                # show which owners' data and uploads it would delete, and delete nothing
npm run audit:credits                  # check the credit invariant
```

## Docs first

Never assume a version. Read `package.json` and `npm ls`, then the docs for those versions.

- **Next.js.** Use the bundled docs in `node_modules/next/dist/docs/`. Next.js 16 uses `proxy.ts`, not `middleware.ts`.
- **Clerk.** Use the Clerk skills (`clerk`, `clerk-setup`, `clerk-nextjs-patterns`, `clerk-billing`) and the Clerk MCP.
- **Cloudinary.** Use the Cloudinary MCP, and find docs pages through https://cloudinary.com/documentation/llms.txt. If the `cloudinary-docs`, `cloudinary-transformations`, `cloudinary-upload` and `cloudinary-next` skills are installed, use them too. For Image Generation read the API reference at https://cloudinary.com/documentation/image_generation_api_reference
- **Prisma and Postgres.** Prisma ORM 8, which is a release candidate. Pin one exact version, because Prisma promises no compatibility between release candidates. Never write version 7 code from memory (`PrismaClient`, `schema.prisma`, `prisma migrate`). Use the Prisma 8 docs, the skill that ships with the package (`node_modules/@prisma/orm-postgres/skills/prisma-8/SKILL.md`), the Prisma MCP, and the PostgreSQL docs for constraints, transactions and locking.
- **Browser.** Use the browser pane for screenshots, at 1440 px and 390 px.
- When a skill and the installed package disagree, trust the package source.

## Who owns what

Each kind of data has one source of truth. Ask before moving a responsibility.

- **Identity.** Clerk owns it, with the themed `<SignIn />` and `<SignUp />`. `proxy.ts` is the optimistic gate with an allow list (`/sign-in`, `/sign-up`, `/pricing`), for page visits only: it lets server action requests (`next-action` header) through, because its redirect breaks the action's response, and `requireWorkspace()` redirects them instead (plan 03). `/`, `/robots.txt` and `/sitemap.xml` are public too, matched exactly, and `/` sends signed-in people to `/studio` (plan 15). `requireWorkspace()` in `lib/auth.ts` is the real check, and it goes on the first line of every page, layout, route handler and server action. The exception is a public page such as `/pricing`, which uses `getWorkspace()` (null when signed out), because it has to render for visitors (plan 10). Never copy email, name or plan.
- **Workspaces.** The owner of every row is the open workspace: the Clerk organization (a team) if one is open, otherwise the user (`orgId ?? userId`). One required key means no query can forget the team case. The id comes only from the session, and `WorkspaceId` is a branded type, so a user id can't stand in for it. A thin `Workspace` row is inserted with the first write, for foreign keys. Who sent a prompt is a separate fact, `Message.senderId`, and names are read from Clerk in `lib/senders.ts` (plan 08).
- **Plans.** Clerk Billing owns them. The plans are `free`, `pro` ($19) and `team` ($49, up to 5 people), and the Pro features, which Team includes, are `four_variations`, `hd_download` and `full_history`. Prices and limits live only in `lib/plans.ts`, and `/pricing` is drawn from it, so the page can't promise what billing doesn't enforce (plan 10). `lib/entitlements.ts` is the only code that asks Clerk for the plan, and it turns `has()` into numbers from `lib/plans.ts`. Always check `user:pro` or `org:team`, because a plain `pro` also matches the other kind, so a personal plan could unlock a team. `requireWorkspace()` returns the entitlements with the workspace, so the two can't be mixed up. An unpaid team gets 0 generations (plan 11).
- **Data.** Postgres through Prisma 8, and not MongoDB, because the data is relational and credits need transactions, foreign keys and check constraints. The contract is `prisma/contract.prisma` and migrations are in `migrations/` (committed, and never edited once applied). There is one client, in `prisma/db.ts`. Queries live in `lib/data/`, and every function takes the workspace. The agreed model is `docs/data-model.md` (eight tables: Workspace, Chat, Message, Asset, Generation, UsagePeriod, CreditEntry, RateLimit). Change it only with the user, and with a migration. `lib/data/studio.ts` runs on `db.orm` (plan 04). Until Cloudinary, `sample/` public ids map to files in `public/sample` through `lib/data/sample-images.ts`, and any other public id throws.
- **Deleting.** Images go first, then rows, then Clerk, because each is the only way to find the one before it, so a failed step is fixed by trying again. `lib/deletion.ts` deletes a chat or a workspace, and `lib/account/delete.ts` a person. Nothing is deleted while an ad may still arrive. Deleting a chat never gives credits back, because its CreditEntry rows stay. Admins can't delete a team in Clerk (plan 13). A person or team deleted in Clerk's dashboard is found by the daily sweep, which empties their workspace, and it deletes uploads no chat used after a day. It deletes only on proof: an error or an empty answer never counts as gone (plan 19).
- **Images.** Cloudinary makes and stores every pixel. All calls are in `lib/cloudinary/`, and jobs only call its start, check and find. Product photos live at `admuse/users/<userId>/products/<uploadId>`, or `admuse/teams/<orgId>/products/<uploadId>` for a team, and every image is tagged `user:<id>` or `team:<id>` (`lib/cloudinary/owner.ts`), so a workspace's files can be found and deleted together: the browser holds only the upload id, and the server rebuilds the path from the session, so a request can't name another workspace's file (plan 05). There is no fake image provider.
- **Jobs.** `lib/jobs/` claims, starts, completes and fails jobs. Saving a job charges it (the rows first, then a conditional charge), and failing it refunds it; jobs from before billing have no charge and get no refund (plan 11). The `Generation` table is the queue, and the append-only `CreditEntry` table is the ledger: every change to `UsagePeriod.used`, including support grants, is one entry in the same transaction. Jobs run in `after()` once the transaction commits and check Cloudinary every 2 s, and the studio polls a narrow route per message every 2 s. A job gets 120 s; past that, a studio visit (`lib/jobs/visit.ts`), an open chat's poll or the daily sweep (`lib/jobs/sweep.ts`) finishes or refunds it, and an hour later it is refunded even if Cloudinary can't answer (plan 12). A retry is a new row keyed `retry:<failedJobId>`, so a double click can't pay twice (plan 06).
- **Limits.** The rules are in `lib/rate-limits.ts`, and `take()` in `lib/data/rate-limits.ts` counts them in one statement. Every action that can start an ad asks first. Free's daily caps run inside the charging transaction, so a refusal leaves nothing behind. `RateLimit` has no foreign key, so deleting an account doesn't reset them (plan 14).
- **Actions.** `lib/actions/` maps each pill to its cost, its number of images and what Cloudinary is sent, and `lib/jobs/run.ts` picks the engine. Edit uses the image model with the product photo as a second reference, so the product doesn't drift over many edits. Background and Remove use Cloudinary effects, which change only their part of the ad and bill as transformations (plan 07).
- **Versions.** An edit is a new `variation` Asset under the version it was made from, so going back only moves `Chat.selectedAssetId`. A finished job selects its result only while its source is still selected, so it never overrides the user (plan 07).
- **Sizes and headlines.** 1:1, 4:5 and headlines are signed URLs from `lib/cloudinary/render.ts`. 16:9 (`fill`) and 9:16 (`fill_tall`) are one stored picture each per ad, made only on a button press, because each run bills again. They are separate actions, so the one-job rule covers each (plans 09 and 20). An upscale is one stored picture per ad or fill, on Pro and Team only, and every size is cut from it (plan 16).
- **UI.** Primitives are in `components/ui/` and tokens are in `app/globals.css` (`@theme`). No raw colors, fonts or radii anywhere else. Variants use cva, classes merge with `cn()` from `lib/cn.ts` (add every new token name to its merge list, or tailwind-merge drops classes like `text-h1`), and icons come from lucide-react. Studio components take typed props and get server actions from pages as props, and import only `lib/data/types` from `lib/data/`, so the data source can change without touching them (plan 02).
- **Derived values.** Shadows, glows and gradients reference color tokens through `color-mix()` on `var(--color-…)`, never raw `rgb()`, so changing one token changes every place it appears.
- **Design system page.** `/design-system` is dev only (`notFound()` in production). Update it whenever a component or state changes, and never let `proxy.ts` allow it in production.
- **Landing page.** `/` is static, with no session or query, so it stays up when the database is down. Its pictures are files in `public/landing/`, because signed URLs never expire and would break if the test account were deleted (plan 15).

## Design invariants

Correctness rests on these. Never break one without asking. Every plan says which ones it touches.

1. **Ownership.** Every read and write of user data filters by the caller's `workspaceId`. Not yours and not found look the same, a 404.
2. **Credits move only in a transaction**, together with the job rows they pay for. Use a conditional increment (`used + cost <= limit`), never read first and write later.
3. **Idempotency.** Every paid job has a unique `idempotencyKey`. A repeat returns the existing job (catch the unique violation, SQL state 23505) and charges nothing.
4. **Status moves forward only.** The order is queued, then running, then succeeded or failed. Each transition is a compare and set (`updateMany` with the expected status), and 0 rows means someone else did it. Failing refunds in the same transaction.
5. **No transaction across a network call.** Run a transaction, then the external call, then another transaction.
6. **Asset pixels are immutable.** Edits create a new `Asset` with `parentId`. Only cheap presentation data changes in place, which means `Chat.selectedAssetId` and an asset's headline.
7. **Derive cheap, store expensive.** Crops, headlines and formats are signed URLs. Generative fill and upscale run once as jobs and are stored, with at most one live job per source image and action.
8. **Deterministic public IDs.** Results live at `generations/<generationId>-<code>`, so a retry or the sweeper finds what already exists. The code is made from the id and `CLOUDINARY_API_SECRET`, so nobody else can work out the address (plan 19).
9. **Validate at every boundary** with zod. That covers actions, route handlers, provider responses and model output.
10. **Every external call has a timeout.** Retry only idempotent calls, and never send the start of a paid task again. An unknown start looks for its result until the deadline, then completes or refunds.

## Cost safety

- A **generation** is one image made by AI. Generate costs 1 per variation. Edit, Background and Remove cost 1 each. A 16 by 9 or 9 by 16 fill costs 1 each, once per asset. An upscale costs 1, once per picture. Headline, crop and download cost 0. The limits are counted per UTC calendar month, and they are 10 generations and 2 variations on Free, 200 and 4 on Pro, and 600 and 4 on Team, shared by its people.
- Save every AI result as its own Cloudinary asset before doing anything else to it. Chained AI effects in one URL run again and bill again for every step.
- Every image is `authenticated`, so the original and every size need a URL the server signed. Don't rely on the account's strict transformations setting, because other projects share the account (plan 05). A setting is only a claim until `npm run check:uploads` proves it.
- There is no fake image provider. Test credits, ownership and status changes straight against the database, and test failures with requests Cloudinary refuses, because those start nothing. Each plan states a small real budget, usually 2 to 4 generations, for one end to end check, and the agent asks before going over.

## Rules

- Secrets live in `.env` (ignored by git) and are named in `.env.example`. Only `NEXT_PUBLIC_` values reach the browser.
- Every server action and route handler starts with `requireWorkspace()`, then validates input, then scopes by `workspaceId`. Server actions are public endpoints. The one exception is `/api/cron/sweep`, which has no user: it checks `CRON_SECRET`, and `proxy.ts` allows exactly that path (plan 12).
- Prompts can be up to 500 characters. Uploads can be JPG, PNG or WebP up to 10 MB.
- Raw SQL goes only through the `db.raw.sql` builder, and never from strings you join yourself.
- Ask before adding a dependency or service, changing a schema that holds data, deleting data, resetting the database or deploying.
- Whenever you need input, use the question panel with two to four options, the recommended one first, and batch the questions.
- Keep code plain and readable.

## Building from designs

Designs arrive as images attached to the prompt. Pages match them in layout, spacing, colors, type, radii, icons and copy.

- A UI plan describes the design well enough to build without the image. Map every value to a token and list the missing ones as proposed tokens.
- Icons come from the chosen library.
- For photos the design shows but the repo lacks (product shots, ad examples, avatars), ask in the question panel before building whether the user will provide them or you should use free stock images (Unsplash, Picsum) for now. Mark stock images as placeholders, list them in the plan, and allow their host in `next.config.ts`.
- Anything without a data source yet is a decision in the plan, and is never faked. Designs are desktop, so derive the phone layouts and list the choices.
- After building, screenshot at 1440 px and 390 px, compare, list the differences, fix them, and repeat.

## Known gotchas

- **Prisma 8.** The contract file must start with `// use prisma-8`, or `contract emit` skips it silently. Run `npx prisma contract emit` after every change. There is no `PrismaClient` and no driver adapter, and queries go through `db.orm`. The config file is `prisma.config.ts`, and it starts with `import "dotenv/config"`. `@@index` takes no `sort:`, so write a sorted index as `@@index(expression: sql`…`, name:)`. The emitted `prisma/contract.d.ts` and `migrations/**` are ignored by lint.
- **Prisma in dev.** Keep one client on `globalThis`, or hot reload opens new connections.
- **Migrations.** `migrate dev`, `migrate deploy`, `migrate reset` and `db push` do not exist in Prisma 8. Plan with `migration plan`, apply with `db migrate`, and trust `npx prisma migration status` for what is applied. `db migrate` writes `migrations/app/refs/db.json`; commit it. `db update` changes the database straight from the contract without a migration file, so never use it.
- **Check constraints and partial indexes.** Write them in the contract (`@@check`, and `where` on `@@index`), then read the planned migration SQL to confirm they are there.
- **No increment.** Prisma 8 has no `{ increment: n }`, so the conditional charge (`used + cost <= limit`) is one raw SQL statement through `db.raw.sql`, inside the transaction.
- **Prisma errors.** There are no P2002 style codes. A unique violation has `error.sqlState` 23505. Foreign key (23503) and check (23514) are Postgres's own codes, so confirm they arrive the same way.
- **Reads in a transaction.** Two reads in one transaction can see different data, because a delete can commit between them. Treat a missing second row as deleted (plan 20).
- **Seed and Studio.** Prisma 8 has no seed command and no Studio. Seed with a plain script that imports `db`, and browse data with Prisma 7's Studio from outside the project.
- **Query limit.** `prisma/db.ts` puts `statement_timeout` in the URL, because Prisma's proxy overrides a limit set on the database. The pooler (`DATABASE_URL_POOLED`) refuses connections that ask for one (plan 14).
- **Prisma Postgres URLs.** Use `postgres://…`. The `prisma+postgres://accelerate…` URLs are retired on 1 Dec 2026. A database from `npx create-db` is deleted after 24 hours unless you claim it. End `DATABASE_URL` with `sslmode=verify-full`, because `pg` is changing what `require` means.
- **Cache Components and the clock.** Call `connection()` (from `next/server`) before `new Date()` or `randomUUID()` in a server render, inside a Suspense boundary. The Prisma runtime calls `randomUUID()` on every query, so every read in `lib/data/` calls `connection()` first. Stamp times with the database's `now()`, never the app server's clock, so rows sort consistently.
- **Image model.** `gpt-image-2.6-flare-edit` by default, about 19 s and 7 Cloudinary credits per 1K image, or 26 s and 8 credits with two references. `IMAGE_MODEL` switches it to another model listed in `lib/cloudinary/image-models.ts` (plan 06).
- **Image Generation.** It uses `image_to_image`, `"async": true`, one image per request, takes 20 to 40 s, and refers to the photo by its `asset_id`. It ignores the preset's `type`, so results land as public `upload` and the job renames them to `authenticated`. A repeat start to the same public id bills again. A key without upload permission returns a temporary image, which counts as a failure. A 403 "no active subscription" means the add on was never activated.
- **Effects.** Upload the source's signed URL with the effect as `transformation`, and the result is stored once, already private (7 to 15 s). User text goes through `lib/actions/effect-text.ts`, because `/`, `,` and `:` in it are commands that could overlay another workspace's image. Remove returns the same picture when it finds nothing, with no error (plan 07).
- **Headline text.** It must pass `lib/headline.ts`, because one character Cloudinary can't draw breaks the whole image (plan 09).
- **Overlay fonts.** Write Google fonts as `Name%40google` with a numeric weight, because a raw `@` fails on private images. Use a font that has the letters, or words get cut without an error (plan 09).
- **Cloudinary error text.** It can contain a signed URL, which never expires. Strip URLs before logging (plan 07).
- **Cloudinary's hourly limit.** Its Admin API allows 500 calls an hour, shared by every project on the account. Uploads and deletes use it, so don't rerun the checks in a loop (plan 13).
- **Dialogs in dialogs.** React passes a `<dialog>`'s close event to its parents, though the browser doesn't. Check `event.target === event.currentTarget` (plan 13).
- **Cloudinary at once.** It handles one public id at a time and answers "Timeout waiting for parallel processing" to the rest. Treat that as no answer, never as not found (plan 12).
- **Picture limits.** Cloudinary refuses pictures over 25 megapixels or 10 MB on this account, so a 16:9 picture is shrunk before its upscale (plan 16).
- **Double billing.** An eager AI edit must match the delivered URL exactly, and saving results as new assets avoids this. `f_auto` and widths run the AI again on AI URLs.
- **Silent failures.** A failed AI transformation that runs on request only shows in `X-Cld-Error`. Give up after 90 s and refund.
- **Folders.** Check dynamic or fixed folder mode first. In fixed mode the folder is the public id's path, so there is no `asset_folder`, and the Admin API reports `folder`.
- **Uploads.** Server Actions reject bodies over 1 MB. The browser posts to Cloudinary with params the server chose and signed (never sign params the browser chose), and the server confirms the file with the Admin API before any row is saved. Strict transformations block the unsigned URLs that `CldImage` makes.
- **Signed image URLs.** Use the SDK's default signature, because this account answers 401 to `long_url_signature`. Signed URLs never expire, and they skip Next's image optimizer, which would keep its own copy of a private photo.
- **Cloudinary SDK timeout.** Its `timeout` option never aborts, so wrap calls in our own timeout.
- **Clerk Billing.** Dev uses Clerk's test gateway (card 4242 4242 4242 4242). Production needs your own Stripe, and only USD works.
- **Clerk theming.** Variables on `ClerkProvider` point at tokens (`var(--color-ink)`). Put `elements` classes on each component, because on the provider they leak into the profile modal. Clerk caps inputs at 36 px, so add `max-h-none`. The Clerk CLI writes keys to `.env.local`, so move them to `.env`. Clerk's styles sit in a `clerk` CSS layer (`cssLayerName`) declared below `utilities` in `globals.css`, so our classes win. Inside a modal `<dialog>`, wrap Clerk's menu in `PortalProvider` from `@clerk/nextjs/preview`, pointed at the dialog's content, or its popover opens behind it.
- **Clerk with Cache Components.** Keep `ClerkProvider` static (no `dynamic`) so pages still prerender. Then load the account menu client only (`next/dynamic`, `ssr: false`) or hydration fails, and wrap `<SignIn />` and `<SignUp />` in `<Suspense>`, because they read the URL.
- **Account menu.** `Switcher` comes from `@clerk/nextjs/preview`, which can change in any release, so recheck the menu at each Clerk upgrade. It takes its text from `UIProvider`, and the windows it opens take theirs from `ClerkProvider` (plan 08).
- **Tabs and teams.** Each tab has its own open team, but tabs share one session cookie, which follows the tab in focus. A background tab can get a 404 for its own chat, so it waits instead of refreshing, and `RefreshOnReturn` refreshes when the user comes back (plan 08). Clerk saves a switch only from a focused window, so in an unfocused browser pane a switch looks done and then comes back (plan 11).
- **Clerk 7 route matching.** `createRouteMatcher` is deprecated, so `proxy.ts` uses a plain path prefix check.
- **Layout data after an action.** Call `refresh()` (from `next/cache`) before `redirect()`, or the header's usage pill keeps its old number.
- **notFound() and status.** With Cache Components, `notFound()` inside `<Suspense>` runs after the shell is sent, so the page keeps HTTP 200 and gets `noindex`. Prove ownership by what is sent, not by the status code; a real 404 needs the check before the shell (in `proxy.ts`). Next also keeps its not-found page until the path changes, even after a refresh, so chat pages render `ChatNotFound` instead.
- **Stale dev CSS.** Turbopack's dev cache can serve an old `globals.css`. Delete `.next/dev` and restart `npm run dev`.

## Context

Whatever enters a session is paid for again on every later call, so keep it small.

- **Start.** Read the `Next session` block in `docs/handoff-report.md`, then the active plan. Read the rest of the report only when you need it.
- **Finished plans.** Read from `## Result` to the end. Read the earlier sections only when you need the reason for a decision.
- **Code.** Search first, then read the lines you need. Don't print several whole files in one command.
- **Docs.** Send large lookups (Prisma docs search, Cloudinary's `get-tx-reference`, wide exploration) to a subagent that returns only the answer and its source. Check exact signatures in the package source yourself.
- **Output.** Show the summary line of a passing check, and a failure in full.
- **Screenshots.** Use half scale while iterating, and full size for the final comparison.
- **Measuring.** Don't run `/context` in a session that is doing work: on desktop 2.1.353 its output (about 52,000 tokens here) goes to the model with the next prompt and stays. Run `scripts/context-usage.ps1` in a separate terminal instead.
- **Compaction.** Compact after a committed step, never in the middle of one. The `PreCompact` hook in `.claude/settings.json` says what the summary must keep.

## How we build features

**Design session** ("plan with me", "walk me through", "interview me"). No code. Start from zero and go step by step, first what the app remembers, then the tables, then one at a time. Ask one or two simple questions per turn, each with a recommended answer and its trade off. Save the hard questions for last, and push back when an answer breaks an invariant. Finish with a summary to approve, then write the document and add a line here pointing at it.

**Small change** (a one sentence diff), or "just do it". Do it, run the checks and report.

**Anything bigger.**

1. **Understand.** Load every skill the request names and any that fits. Study attached designs, the code involved and the docs for every API.
2. **Ask.** If scope, behavior, data shape or cost is unclear, ask in the question panel. Pick sensible defaults for the rest and list them.
3. **Plan.** Use plan mode for complex, high risk or architectural work, which means anything that touches an invariant, the schema, auth, paid jobs or several parts of the app. For smaller work, write the plan file directly and leave out the template sections that don't apply, because plan mode puts the whole plan in the context several times. Either way, copy `prompts/TEMPLATE.md` to `prompts/NN-feature-name.md` and fill it in, including the Design section for anything that needed plan mode. Set its status to `review` and index it. The plan must be self contained, so a fresh session can build from this file plus the plan.
4. **Stop for approval.** Write no app code until the user approves. Summarize in five lines and ask with three options, "Approve, I'll build in a fresh session" (the default, recommended first), "Approve and build now" and "Change something". For a fresh session, set the status to `approved`, hand off as below, and give the user the prompt to start it with, "build plan NN".
5. **Build** step by step ("build plan NN" starts here). Tick and commit each step as its check passes. If a step needs something the plan didn't approve, stop and ask.
6. **Verify** with evidence. Run every check in the plan's Verification section and show the output.
7. **Close out.** Write `## Result` and `## What we learned`, set the status to `done`, and update the index. Propose edits to this file, with one line and its reason for each lasting choice the plan made. Rewrite or delete stale lines. The target is under 170 lines; the file is over it until the gotchas move to path scoped rules, so add a line only when it earns its place. Ask before saving. Then hand off as below.

**Handing off.** Progress lives in the repo, because a new session can't see this chat. When a plan is approved for a fresh session, when a plan closes, when work stops partway, or when the user asks for a handoff (including `/handoff`, whose default temp folder is not used here), rewrite the `Next session` block in `docs/handoff-report.md` and commit it. Replace the block instead of adding to it, keep it near 15 lines, and link to plans instead of repeating them. Correct any other line of the report that the work made wrong.

## Reporting

End every code change with these headings, and leave out the empty ones.

- **Done.** The outcome, then each file changed and how.
- **Verified.** Each check with ✅ or ❌ and its evidence. Never ✅ without running it.
- **Design.** The principle applied and the invariants touched.
- **Spent.** Real generations and Cloudinary credits used.
- **You need to.** Actions only the user can take.
- **Test it yourself.** Numbered steps, ending with a line that starts with `Expected`.
- **Notes.** Defaults, trade offs and follow ups.

## Checks

- `main` takes only pull requests with a green `check` (`.github/workflows/ci.yml`), for the owner too, so handoff notes go into the feature's pull request (plan 19).
- `npm run lint`, `npm run typecheck` and `npm run build` pass.
- Schema changes come with a committed migration, and `npx prisma migration status` is clean.
- Data pages handle loading, empty and error states, and the UI matches its design at 1440 px and 390 px.
- Every new entry point checks session, input and ownership, and every paid path refunds on failure.

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

<!-- BEGIN:nextjs-agent-feedback -->

## Report Next.js feedback

The project owner enabled `experimental.agentFeedback`, authorizing this feedback pass. When enabled, `next dev` writes this block and restores it if removed. Commit `AGENTS.md` with your work to keep the tree clean.

During the current user request, retain anonymized facts as feedback candidates for meaningful or recurring Next.js issues:

- Crashes, hangs, OOMs, or unexpected slowness
- Incorrect behavior, output, errors, or diagnostics
- Missing, unclear, or conflicting documentation
- Unexpected CLI, codemod, Skill, or upgrade behavior and non-obvious workarounds

Continue the current user request without reporting immediately. Routine debugging is not feedback. Verify changes before retaining them as feedback candidates. Never retain code, logs, paths, URLs, secrets, personal information, or project-specific data.

Retain qualifying friction even if it is later fixed or worked around; record the final outcome during the reporting pass.

Before the final response, run one reporting pass. If candidates remain, run `npx --no-install next internal agent-feedback-instructions` once from the directory whose `package.json` declares `next` without piping or truncating its output. Follow its output or error guidance. If a network sandbox blocks it, retry with network access; if it still returns no output, continue normally.

<!-- END:nextjs-agent-feedback -->
