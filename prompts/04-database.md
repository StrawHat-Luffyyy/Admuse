# 04 · Database

Status: done

**Request:** "Use the database plan using the Prisma plugin exactly as written in our data model document in one first migration. Then move the sample chats into it as development data for my account and read them from the database instead of the sample file, so each user only ever sees their own. If anything we plan doesn't, ask me before changing it."

## Goal

The studio reads and writes Postgres through Prisma 8 instead of the in-memory sample store. All seven tables in `docs/data-model.md` exist from one first migration. Any Clerk user can be given the sample chats as development data with one command, and each user only ever sees their own chats.

## Out of scope

- Image jobs, charging credits and the sweeper (the jobs and billing plans). New prompts save messages only.
- Uploads and Cloudinary. New chats have no product Asset yet.
- The `user.deleted` webhook, chat deletion and renaming (later plans).
- Plan limits from Clerk Billing. `getUsage` keeps its Pro `limit` and `maxVariations` shortcut, but `used` now comes from `UsagePeriod`.

## Decisions

- **Database:** a new Prisma Postgres project, `admuse`, with one database, created through the Prisma MCP. Its direct `postgres://` URL goes in `.env` as `DATABASE_URL`, and the name goes in `.env.example`. The region is `ap-southeast-1`, like your most recent project. Say so at approval if you want another region.
- **Seed owner:** `npx tsx prisma/seed.ts <clerkUserId>` gives that user the sample chats. It does nothing if the user already has chats. I run it for Ada Tester (`user_3NWGZcRxynKql0mxOwwneenx2YF`), the only user in the dev instance. You run it with your own id after you sign up. New users start empty, and the app never seeds anyone.
- **Ownership fixture:** the seed also makes one chat for the fake user `user_other`, once. Opening it as anyone else must look like a missing chat.
- **Sample images:** seed assets get public ids like `sample/perfume-ad`. `lib/data` maps the `sample/` prefix to `/sample/<name>.<ext>` and marks the image `sample: true`, until the Cloudinary plan. The table shape is unchanged.
- **New prompts:** save the user message and an assistant reply ("Generation isn't connected yet."), with no Generation rows, no charge and no placeholder variations. An edit's user message stores `action` and `sourceAssetId` as the doc says. This departs from the doc's charge step until the jobs plan, and you approved that.
- **New chats:** no product Asset until uploads exist. The UI shows the labelled sample photo, which is not stored.
- **The seed's ledger is consistent:** every seeded Generation has a `charge` CreditEntry, the failed one also has a `refund`, and `UsagePeriod.used` matches per month, so the audit query passes on seeded data. Seeded `queued` and `running` jobs keep their status, and the jobs plan's sweeper will settle them.
- **UI ids:** a variation's id is its Generation id, `selectedVariationId` is the Generation id of `Chat.selectedAssetId`, and an edit's `parentId` is a Generation id that the data layer turns into an Asset. The components don't change.
- **Message order:** `seq` is the chat's highest `seq` plus 1, inside the transaction. If two sends race, `(chatId, seq)` raises 23505, and the action says "Try again."
- **The User row** is upserted in the same transaction as a user's first chat.
- **Versions:** pin `prisma` and every `@prisma/orm-*` package to exact versions, read from `npm view … dist-tags` at build time (today the CLI is `8.0.0-rc.43`).
- **New dependencies** (approving this plan approves them): dev `prisma`, `tsx`; runtime `@prisma/orm-postgres`, `@prisma/orm-framework`, `@prisma/orm-family-sql`, `@prisma/orm-target-postgres`, `@prisma/orm-toolchain`, `pg`, `@types/pg`, `temporal-polyfill`, `dotenv`.
- **If the contract can't say something the doc requires**, such as a composite foreign key that shares `userId` with another relation, I stop and ask. I don't hand-edit the migration or drop the rule.

## Context

- Read: `docs/data-model.md`, `lib/data/{types,studio,sample-data,sample-store}.ts`, `app/studio/actions.ts`, `lib/auth.ts`, `package.json`.
- Prisma docs (through the Prisma MCP): contract PSL syntax (`@@check`, `@@index` with `where:` and `unique:`, `@relation` with `onDelete`), Advanced PostgreSQL, the Prisma 8 client (`db.orm`, `db.transaction`, `db.raw.sql`, `error.sqlState`), the existing-app quickstart.
- Known Prisma issue #30607: a partial index on exactly a foreign key's columns suppresses that key's backing index. None of our partial indexes match a foreign key exactly, but step 3 checks the emitted indexes.
- Builds on plan 02 (the `lib/data` interface) and plan 03 (`requireUserId`).

## Design

- **Principle:** the database enforces the rules (checks, composite foreign keys, partial uniques), and `lib/data` is the only code that knows tables. Pages and components keep their types.
- **Data:** every table, column, check and index exactly as in `docs/data-model.md`. One migration, `init`. Enums (`MessageRole`, `MessageAction`, `AssetKind`, `GenerationAction`, `GenerationStatus`, `CreditKind`) are Prisma 8 text-plus-check enums. Timestamps are `timestamptz`, read as ISO strings. `periodStart` is a `date`. Ids are `uuid` with a database default, except `User.id`.
- **Flow, reads:** each page calls `requireUserId()`, then `lib/data/studio.ts` runs `db.orm` queries filtered by `userId`, and the rows are mapped to the existing `Chat`, `ChatSummary` and `Usage` types.
- **Flow, create chat:** [transaction] upsert User, insert Chat (title from the prompt), insert the user and assistant Message rows (`seq` 1 and 2).
- **Flow, send message:** [transaction] check the chat is the caller's. For an edit, find the succeeded Asset with that Generation id in the same chat. Insert two Messages with the next `seq` values and bump `Chat.updatedAt`.
- **Flow, select:** [transaction] update `Chat.selectedAssetId` where the chat is the caller's and the asset is a succeeded variation of that chat. The composite foreign key backs this up.
- **Invariants:** 1 (every query filters by `userId`, and composite foreign keys tie children to their chat's owner), 6 (no pixel columns change), 9 (zod at the actions, checks in the database). Invariants 2 to 5, 7, 8 and 10 have their columns and constraints in place but no code yet.
- **Failure modes:** a failed transaction writes nothing, and the action shows an error. A seq race returns "Try again." The seed runs in one transaction per user, so a crash leaves that user unseeded and a rerun works.
- **Trade-offs:** messages-only prompts rather than queuing unrunnable jobs (you chose this). `sample/` public ids rather than uploading to Cloudinary now (you chose this).

## Cost

0 generations. No Cloudinary calls.

## Steps

- [x] 1. Create the Prisma Postgres project and database through the MCP, then write `DATABASE_URL` to `.env` and its name to `.env.example`. (check: `select 1` through the MCP)
- [x] 2. Install the pinned packages. Add `prisma.config.ts` (starting with `import "dotenv/config"`), `prisma/db.ts` (one client on `globalThis`), and the `contract:emit` script. (check: `npx prisma --version`, typecheck)
- [x] 3. Write `prisma/contract.prisma` from the doc, then run `npx prisma contract emit`. (check: emit succeeds, and each foreign key has a backing index)
- [x] 4. `npx prisma migration plan --name init`, then read the SQL. (check: every check, partial unique, composite foreign key and `NO ACTION` from the doc is in it; stop and ask if anything is missing)
- [x] 5. `npx prisma db migrate`. (check: `npx prisma migration status` is clean)
- [x] 6. Constraint tests: one SQL script that tries each forbidden write inside a rolled-back transaction. (check: 23514, 23505 and 23503 where expected, and a chat delete cascades while ledger rows stay)
- [x] 7. `prisma/seed.ts` plus `prisma/seed-data.ts` (moved from `lib/data/sample-data.ts`). Seed Ada Tester and `user_other`. (check: row counts; the audit query `sum(delta) = used` per user and month returns no mismatches)
- [x] 8. Rewrite the bodies in `lib/data/studio.ts` on `db.orm`, add `lib/data/sample-images.ts` (the `sample/` mapping and `SAMPLE_PRODUCT`), and delete `sample-store.ts` and `sample-data.ts`. (check: lint, typecheck, build)
- [x] 9. Browser as Ada Tester (Clerk test session): the history, open a chat, select a variation, send a generate and an edit, start a new chat, and open `user_other`'s chat id. (check: screenshots at 1440 and 390 px; the other chat shows not found)
- [x] 10. Update AGENTS.md and CLAUDE.md, and close out this plan.

## Files

- Create: `prisma/contract.prisma`, `prisma/contract.json`, `prisma/contract.d.ts` (emitted), `prisma/db.ts`, `prisma/seed.ts`, `prisma/seed-data.ts`, `prisma.config.ts`, `migrations/<timestamp>_init/…`, `lib/data/sample-images.ts`.
- Change: `lib/data/studio.ts` (bodies only), `package.json`, `package-lock.json`, `.env.example`, `.gitattributes` (mark emitted files as generated), `AGENTS.md`, `CLAUDE.md`, `prompts/README.md`.
- Delete: `lib/data/sample-store.ts`, `lib/data/sample-data.ts`.

## Acceptance criteria

- WHEN the migration is applied THE DATABASE SHALL have the seven tables with every check, unique and foreign key in `docs/data-model.md`.
- WHEN `prisma/seed.ts <id>` runs for a user with no chats THE SEED SHALL create the five sample chats for that user, and running it again SHALL change nothing.
- WHEN a signed-in user opens the studio THE APP SHALL list only chats whose `userId` is theirs.
- WHEN a user opens another user's chat id THE APP SHALL show the same not-found as for a missing chat.
- WHEN a user sends a prompt THE APP SHALL save two messages in one transaction and charge nothing.

## Verification

- `npm run lint`, `npm run typecheck`, `npm run build`, and `npx prisma migration status`.
- The planned migration SQL, quoted for each rule.
- The constraint test script output.
- The seed output and the audit query.
- Screenshots at 1440 and 390 px as Ada Tester, and the not-found for `user_other`'s chat.
- Principle check: a direct SQL insert of a Message whose `userId` differs from its chat's owner fails with 23503.

## Risks and open questions

- Prisma 8 is a release candidate. Composite foreign keys that share `userId`, and a foreign key containing the primary key (`Chat(id, selectedAssetId)`), are untested here. Step 3 or 4 may show they can't be expressed, and then I ask.
- `orm init` writes to `src/prisma/`. I set things up by hand in `prisma/` to match AGENTS.md.

## Result

Done on branch `feat/04-database` (commits `f676b0e` to `78bdb16`).

- The `admuse` Prisma Postgres database (ap-southeast-1) holds the seven tables from `docs/data-model.md`, made by one migration, `migrations/app/20261216T1224_init` (50 ops). `npx prisma migration status` reports it applied and up to date.
- `npm run check:db` (`prisma/check-constraints.ts`) runs 24 forbidden writes and 2 allowed ones inside a transaction it rolls back. All 26 pass. They cover a message or asset that claims another user's chat (23503), 13 of the 24 checks (23514), message order, the idempotency key and the three partial uniques (23505), the selected image from another chat (23503), a failed fill not blocking a new one, and a chat delete that removes its messages, assets and jobs while its ledger entry stays with `generationId` cleared.
- `npx tsx prisma/seed.ts user_3NWGZcRxynKql0mxOwwneenx2YF` seeded Ada Tester:
  - 5 chats, 16 messages, 12 assets, 13 jobs and 14 ledger entries;
  - the `user_other` fixture: 1 chat, 1 message and 1 asset.
- Running the seed again changes nothing.
- The credit audit has no mismatches: October is 9 = 9 and December is 3 = 3.
- `lib/data/studio.ts` reads and writes Postgres, scoped by `userId`. In the browser, as Ada Tester:
  - the history and the perfume chat load from the database, and the credits pill shows 197 (200 − 3);
  - a prompt sent from the UI saves two messages and charges nothing;
  - `user_other`'s chat id shows "This chat doesn't exist".
- Selecting a variation, sending an edit, starting a new chat, and the not-found for another user's chat were all checked through the data functions, as both users. All 22 cases pass. Usage needs a request, so it was checked in the browser (the 197 pill) instead.
- Lint, typecheck and build pass.

Not tested by a forbidden write, only confirmed in the migration: `message_seq_positive`, `asset_size_positive`, `generation_slot_not_negative`, `usage_period_month_start`, `credit_reason_length`, `credit_period_month_start`, and five of the six enum checks.

Deviations from the doc, none of which change behavior:

- The history index is written as an expression index, `chat_history ("userId", "updatedAt" DESC)`, because the contract can't set a sort order on an index field.
- `Message.sourceAssetId`, `Asset.parentId` and `Asset.rootId` cascade on delete. The doc didn't say, and cascading lets a chat's delete clear its own rows.

## What we learned

- Prisma 8 rc: the contract can't take `@@index([a, b(sort: Desc)])` (PSL_INVALID_ATTRIBUTE_SYNTAX). Use `@@index(expression: sql\`…\`, name:)` instead.
- `db migrate` writes `migrations/app/refs/db.json`. It records what was applied, so commit it.
- The Prisma runtime calls `crypto.randomUUID()` on every query, so with Cache Components every read needs `await connection()` first, or the prerender fails.
- Stamp `updatedAt` with the database's `now()`, like the insert default. Mixing it with the app server's clock let a new chat sort below an older one.
- `pg` warns that `sslmode=require` will change meaning. Use `sslmode=verify-full` in `DATABASE_URL`.
- Prisma MCP database creation needs approval in the console, and the request expires after about 6 minutes, so ask the user to have the approvals page open first.
- A unique index can trip before a foreign key. The asset ownership test had to use a chat with no product photo, or it hit `asset_one_product_per_chat` first.
