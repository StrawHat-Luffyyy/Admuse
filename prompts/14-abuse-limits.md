# 14 · Abuse limits and database connections

Status: done

<!-- review → approved → done, or dropped. Only the user approves. -->

**Request:** "Write plan 14". It covers step 1 of the security audit of 2026-12-22: H1 (no rate limits), H2 (farmed free credits), M4 (late jobs retried every 2 seconds) and M1 (direct database connections).

## Goal

One account can't stop AdMuse for everyone else. Each person has an hourly limit on prompts and a daily limit on uploads, all Free workspaces together can make only so many images a day, and an outage at Cloudinary no longer makes open tabs ask it again every 2 seconds. No query can run forever, each server holds only a few database connections, and one setting moves the app to Prisma's pooler at launch. Normal use looks the same as before.

## Out of scope

- The other audit findings: data left after deletion (M2), abandoned uploads (M3), CI (M5), alerts (M6) and all Low ones.
- Limits by IP address or in Vercel's firewall, and any new service or dependency.
- Limits on headlines, selecting and deleting. The first two never call Cloudinary. Deleting needs a chat, and each chat costs a generation.
- Making fewer Cloudinary calls than described here, and moving to a separate or paid Cloudinary account.

## Decisions

Defaults, for the user to change at review:

- **Limits, in one file, `lib/rate-limits.ts`:**

  | Rule | Counted for | Limit |
  |---|---|---|
  | `prompts`: new chat, send, retry, 16:9 | person | 40 an hour |
  | `uploads`: signed upload slots | person | 40 a day |
  | `free-own`: images queued on Free | workspace | 10 a day |
  | `free-all`: images queued on Free | all Free workspaces | 50 a day, or `FREE_IMAGES_PER_DAY` |
  | `settle`: looks at a late job | job | 1 every 30 s |

- **The daily cap covers Free only.** The audit suggested a cap across all users. That would let farmed accounts lock out paying customers, whose spending their plan already limits.
- **`free-own` exists because refused ads are refunded.** Without it, one account could use up `free-all` with prompts that Cloudinary refuses, and pay nothing. 10 is the whole month's Free allowance, so normal use never reaches it.
- **Limits count attempts, and nothing is given back.** A failed ad may still have cost us money or calls.
- **Limits follow the person, not the workspace,** because one person can open many teams. The two Free rules follow the workspace, because the plan does.
- **Counters live in Postgres.** It is already there, and the same conditional write already protects credits. Redis would be a new service.
- **Fixed windows,** by the database's clock. Someone can use two windows' worth around the hour, which is harmless here.
- **Out of generations means no upload slot.** A photo is only good for making ads.
- **`createChatAction` doesn't check credits before it looks up the photo.** That would be cheaper, but a repeat of a submit that used the last credit would say "full" instead of opening its chat (invariant 3). The `prompts` limit covers it.
- **The app can use the pooler, but stays on the direct connection for now.** It reads `DATABASE_URL_POOLED` when that is set, and `DATABASE_URL` when not. Prisma's commands always use `DATABASE_URL`. These are the names Prisma's Vercel integration sets. The audit suggested switching now, but an open Prisma issue reports that the pooler sometimes holds the first query after a quiet spell, for up to a minute. A new app has many quiet spells, and few visitors to need a pooler.
- **Pool size 5 per server.** A studio page runs several reads at once, so Prisma's suggested 1 would queue them. The direct limit is 45 connections on Free and Starter, so 9 busy servers fit.
- **Query limit 15 s, stored on the database.** See "Measured" for why it can't be in the URL.
- **Clerk's sign-up settings change only in production.** The test users have `+clerk_test` addresses, which "block subaddresses" refuses, and bot protection gets in the way of the browser checks.

## Context

- Code: `app/studio/actions.ts`, `lib/data/generations.ts` (`queue()`, `Spend`, `TooMany`), `lib/data/studio.ts`, `lib/cloudinary/generate.ts` (`assetIdOf()`, `claimResult()`), `lib/cloudinary/uploads.ts`, `lib/jobs/run.ts`, `lib/jobs/visit.ts`, `lib/jobs/sweep.ts`, both status routes, `prisma/db.ts`, `lib/limits.ts`.
- Docs: https://www.prisma.io/docs/postgres/database/connection-pooling (limits, and when to use which host), https://www.prisma.io/docs/guides/postgres/vercel (variable names), https://github.com/prisma/orm/issues/30275 (the pooler holding queries, open).
- Builds on plans 05 (uploads), 06 (jobs), 11 (charges) and 12 (settling).

**Measured on 2026-12-22, reading only:**

- The Cloudinary account has 500 Admin API calls an hour. Photo lookups use them up, whether or not the photo exists: 10 lookups lowered the reported number by 4 both times. That number may lag, so treat each lookup as one call.
- Cloudinary's answer to a photo lookup includes `asset_id`.
- The installed Prisma driver works through `pooled.db.prisma.io` with the same credentials: 40 queries at once, 10 transactions at once and an ORM read all passed, as fast as direct.
- The pooler answered a new connection's first query in about 150 ms after 2 and after 4 quiet minutes. That is one try each, so it doesn't disprove the issue.
- A query limit, by where it is set:

  | How | Result |
  |---|---|
  | `statement_timeout` in the pooled URL | Every connection fails |
  | `options=-c statement_timeout=…` in the pooled URL | Every connection fails |
  | `query_timeout` in the pooled URL | The query stops for us but not on the server, and the next query on that connection timed out too |
  | `statement_timeout` in the direct URL | Works: the server cancels it, and the next query is fine |

- The app's database role is a superuser, so it may set a default on the database.

## Design

- **Principle:** count an expensive request before doing it, in one atomic write, so many requests at once can't slip past the limit.

### Data

One migration, `abuse_limits`. It only adds, so the code on `main` keeps working on the shared database.

- **New table `RateLimit`:** `key text`, `windowStart timestamptz`, `count int`. Primary key `(key, windowStart)`. Checks: `count > 0`, and `key` is 1 to 200 characters.
- It has no foreign key to `Workspace`, on purpose: deleting an account must not reset its counters. A key can hold a Clerk user id, so the sweep deletes rows older than 2 days.
- **New column `Asset.providerAssetId text`, nullable:** Cloudinary's own id for the image, which never changes. Older rows and samples have none.

### Taking from a limit

`take(on, rule, subject, cost = 1): Promise<boolean>` in `lib/data/rate-limits.ts`. `on` is `db` or an open transaction. It is one statement through `raw.sql`:

```sql
INSERT INTO "RateLimit" ("key", "windowStart", "count")
VALUES (<rule:subject>, to_timestamp(floor(extract(epoch FROM now()) / <seconds>) * <seconds>), <cost>)
ON CONFLICT ("key", "windowStart") DO UPDATE SET "count" = "RateLimit"."count" + <cost>
  WHERE "RateLimit"."count" + <cost> <= <max>
```

One changed row means yes, none means the limit is reached. The first insert has no `WHERE`, so `take()` refuses a cost above the limit itself.

### The server actions

Order in `createChatAction`, `sendMessageAction`, `retryAction` and `fillAction`:

1. `requireWorkspace()`, then zod, as now.
2. `take(db, "prompts", userId)`. No: "That's a lot in one hour. Try again a little later."
3. The rest, as now. For a new chat, only now [network call] `findUpload()`.

`signUploadAction` first refuses a workspace with no generations left, using the same words as the studio, then runs `take(db, "uploads", userId)`. No: "That's a lot of photos for one day. Try again tomorrow."

### The Free limits

`queue()` in `lib/data/generations.ts` is the one place that saves and charges jobs. As its last statements, in the same [transaction]:

1. Free workspace: `take(tx, "free-own", workspaceId, cost)`, then `take(tx, "free-all", pool, cost)`.
2. Either says no: throw `FreeFull`. The jobs, the charge and both counters roll back together.

The plain `limit: number` that `Spend`, `retryJob()` and `queueFill()` take becomes a required `Allowance`:

```ts
type Allowance = { limit: number; free: { pool: string; perDay: number } | null };
```

`allowanceOf(entitlements)` in `lib/entitlements.ts` is the only code in the app that makes one. It is required, so a new caller can't forget the cap. `pool` is always `"all"` in the app, and the check script uses made-up pools so it never touches the real one.

The four data functions return `"free-full"`, and the action answers: "Today's free ads are used up. Try again tomorrow, or upgrade to make yours now." It sets `limit: { left: 0, canUpgrade: true }`, so the existing "See plans" button appears under a refused prompt. A refused retry or 16:9 shows the words only, as those do today. No new component.

### Late jobs

`settleDue(workspaceId, ids)` in `lib/jobs/run.ts` keeps the ids for which `take(db, "settle", id)` says yes, and passes them to `settleJobs()`. It never throws.

- **Use it in:** both status routes and `settleWorkspace()`, because people trigger those.
- **Not in:** the sweep, deletion and the worker itself, which each need the answer. Pressing delete again and again on a chat with a late job still asks each time.

### Fewer Cloudinary calls

`findUpload()` and `claimResult()` read `asset_id` from the answers they already get, and return it as `providerAssetId`. `createChat()` and `completeJob()` save it with the row. `claimJob()` hands it to `startGeneration()`, which calls `assetIdOf()` only when there is none.

| Request | Admin API calls before | After |
|---|---|---|
| New chat, 4 ads | 9 | 5 |
| New chat, 2 ads | 5 | 3 |
| Prompt in a chat, 4 ads | 8 | 4 |
| Edit | 3 | 1 |

### The database connection

- `prisma/db.ts` reads `DATABASE_URL_POOLED ?? DATABASE_URL`, with `max: 5`.
- `npm run setup:db` runs one fixed statement over the direct URL, `ALTER DATABASE … SET statement_timeout = '15s'`, and then prints the value a new connection sees, direct and pooled. It is safe to repeat. It is set on the database and not the role, so new credentials keep it.
- A migration that needs longer adds `statement_timeout=0` to the direct URL for that one run, which was measured to work there.

### Invariants

- **1, ownership:** `RateLimit` holds counters, not user content, and nothing in it is ever shown. Subjects come from the session, or from job ids already read for the caller's workspace.
- **2, credits:** unchanged. The Free limits run inside the charging transaction, so a refusal charges nothing.
- **3, idempotency:** a repeat still breaks the unique key first and returns the existing jobs. Its transaction rolls back, so it uses no Free images. It does use one of the 40 prompts.
- **4, status:** unchanged. `settleDue()` only decides when to look.
- **5, no transaction across a network call:** `take()` runs on its own or inside the existing transaction, and neither calls out.
- **6, immutable pixels:** `providerAssetId` is written once, with its row.
- **10, timeouts:** database queries now have one too.

### Failure modes

| What happens | Result |
|---|---|
| 50 requests at the same moment | Postgres takes them one by one on the counter's row. Exactly the limit gets through. |
| The server dies after `take()` | One attempt is used up. Nothing is charged. |
| Two tabs and a visit find the same late job | One asks Cloudinary, and the others wait for the next 30 s window. |
| A visit comes just after a poll has asked | The page can show the old credits until the next refresh. |
| That one dies halfway | The next window asks again. The 1 hour refund still applies. |
| `free-all` is full | Free users see the message. Pro and Team notice nothing. |
| Many Free prompts at once | They share the `free-all` row and wait for each other's transaction, a few milliseconds each. It is taken last to keep that short. |
| A query passes 15 s | Postgres cancels it and rolls its transaction back. The studio shows its error page. |
| `DATABASE_URL_POOLED` is missing | The app uses the direct URL, as today. |
| The pooler holds a query | The 15 s limit doesn't help, because the query never reached Postgres. Remove `DATABASE_URL_POOLED` and redeploy. |
| The sweep doesn't run | Old counters stay a little longer. They no longer count for anything. |

### Trade-offs

- **Postgres counters instead of Redis or Vercel's firewall.** Each prompt costs one or a few extra writes. In return the Free limits are exact, because they commit together with the charge.
- **A shared Free cap can still be used up by many fake accounts.** Then Free stops for the day and the bill stays fixed. Clerk's bot protection makes the accounts harder to create.
- **One shared row for `free-all`.** It would slow down at hundreds of Free prompts a second, far above what 50 images a day allows.

## Cost

No user action changes its price.

Tests: 3 real generations, one new chat on Free (2 ads) and one Edit, about 22 image credits. **Only 4 of 50 image credits are left this month,** so this one test waits until the quota renews. Everything else costs 0 generations and about 100 of the 500 hourly Admin API calls.

## Steps

Branch `feat/14-abuse-limits`, cut from `main`.

- [x] 1. `prisma/db.ts` with the optional pooled URL and `max: 5`, and `DATABASE_URL_POOLED` in `.env.example`. Nothing changes in `.env`. (check: `check:credits` and `check:jobs` pass on the direct URL, and again with the pooled one set for that run only)
- [x] 2. The 15 s limit in the app's own connection. Changed during the build with the user's approval: set on the database, as first planned, it did nothing, because Prisma's proxy sends `statement_timeout=0` with every connection. (check: the app's client cancels a 20 s sleep at 15 s, and its next query works)
- [x] 3. `docs/data-model.md` and the contract, `contract emit`, plan the migration, read its SQL, then apply it. Ask before applying. (check: `migration status` is clean, and `check:db` refuses a count of 0 and an empty key)
- [x] 4. `lib/rate-limits.ts` (rules), `lib/data/rate-limits.ts` (`take()`), and `scripts/check-limits.ts`. (check: 50 at once on a limit of 10 lets exactly 10 through, a new window starts at 0, and a cost above the limit is refused)
- [x] 5. The four prompt actions and uploads. (check: in the browser as Ada, with her counter filled by hand, each gives its message, and a new chat is refused before Cloudinary is asked. Remove the row afterwards.)
- [x] 6. `Allowance`, the Free limits in `queue()`, and the messages. Update the check scripts to the new parameter. (check: `check:limits` covers the cases under Verification, and `check:credits` and `check:jobs` pass)
- [x] 7. `settleDue()` in both routes and the visit. (check: 20 polls at once of a late job, with Cloudinary refusing, look once. `check:sweep` passes.)
- [x] 8. `providerAssetId` from upload and result to the start. (check: a job with a saved id makes no lookup, and one without still does, using a stand-in for the call)
- [x] 9. The sweep deletes counters older than 2 days and logs how many. (check: `check:sweep` sees an old row go and a new one stay)
- [x] 10. Full verification, the launch notes in the handoff, `AGENTS.md` and close out.

## Files

- **Create:** `lib/rate-limits.ts`, `lib/data/rate-limits.ts`, `scripts/check-limits.ts`, `scripts/setup-db.ts`, `migrations/app/<time>_abuse_limits/`.
- **Change:** `app/studio/actions.ts`, both status routes, `lib/data/generations.ts`, `lib/data/studio.ts`, `lib/entitlements.ts`, `lib/limits.ts`, `lib/cloudinary/generate.ts`, `lib/cloudinary/uploads.ts`, `lib/jobs/run.ts`, `lib/jobs/visit.ts`, `lib/jobs/sweep.ts`, `prisma/db.ts`, `prisma/contract.prisma` and its emitted files, `prisma/check-constraints.ts`, `package.json`, `.env.example`, `docs/data-model.md`, the check scripts that queue jobs (`check-credits`, `check-jobs`, `check-sweep`, `check-delete`), and `check-provider`, which starts an image itself.
- **Reuse:** `queue()`, `settleJobs()`, `refusal()`, `getUsage()`, `FewerOrUpgrade`.

## Acceptance criteria

- WHEN someone sends more than 40 prompts in an hour THE APP SHALL refuse the rest without asking Cloudinary or charging anything.
- WHEN someone asks for more than 40 upload slots in a day, or has no generations left, THE APP SHALL not sign another.
- WHEN the Free images of the day are used up THE APP SHALL refuse Free prompts, save and charge nothing, and keep working for Pro and Team.
- WHEN an account is deleted THE APP SHALL keep its counters until they are 2 days old.
- WHEN Cloudinary can't answer about a late job THE APP SHALL ask at most once per 30 s window, however many tabs are open.
- WHEN an ad is started from an image with a saved Cloudinary id THE APP SHALL not look that image up.
- WHEN a query runs longer than 15 s THE DATABASE SHALL cancel it.

## Verification

- `npm run lint`, `typecheck`, `build`, `npx prisma migration status`, `check:db`, `check:limits`, `check:credits`, `check:jobs`, `check:sweep`, `check:delete`, `check:uploads`, `audit:credits`. Don't run `check:jobs` beside `check:sweep`, or the audit beside `check:credits`.
- **Proof of the principle (`check:limits`):** 20 Free workspaces each queue 1 image at once into a made-up pool of 5. Exactly 5 have a job and a charge, the pool's counter says 5, and the other 15 have no job, no charge and no `free-own` count.
- Also in `check:limits`: a paid workspace gets through a full pool, a Free workspace's 11th image of the day is refused after 10 refunds, a repeated submit uses the pool once, and deleting a workspace leaves its counters.
- **Browser as Ada, at 1440 and 390 px:** a normal new chat page, then each of the three messages, with "See plans" on the Free one.
- **Real run, once image credits renew:** a new chat and an Edit. Their `Asset` rows have a `providerAssetId`, and the Edit makes no lookup.

## Risks and open questions

- **Before launch, decide on the pooler:** read the Prisma issue again, and time the first query after 2, 5 and 10 quiet minutes, several times each. If it is clean, set `DATABASE_URL_POOLED` in Vercel. Both URLs must always name the same database, or the app and its migrations drift apart without an error.
- **`FREE_IMAGES_PER_DAY` depends on the Cloudinary plan.** One image uses about 7 image credits, so 50 a day is up to about 10,500 a month. Today's plan has 50 a month. Set it from the plan chosen for launch.
- **The 500 calls an hour stay a ceiling for everyone together:** about 100 new four-ad chats an hour. One account can use at most about 200 of them, so someone with several accounts can still use them up. A paid Cloudinary account of its own is still needed before launch.
- **Prisma's pooler is going to be replaced,** according to its docs. If the app uses it by then, run step 2's check again.
- Not proven: that `ALTER DATABASE` reaches connections the pooler already has open. Step 2 tests it, and they close by themselves when idle. If the setting doesn't come through at all, stop and ask.
- **For the launch list in the handoff:** in Clerk's production instance, turn on bot protection, and block disposable addresses and subaddresses.

## Result

Shipped as planned, except for the query limit. Prompts and uploads are limited per person, Free has a daily cap per workspace and one for all of Free, late jobs are looked up once per 30 s, and a new four-ad chat needs 5 Admin API calls instead of 9.

Differences from the plan:
- **The 15 s query limit is in `prisma/db.ts`, not on the database** (approved by the user during the build). `ALTER DATABASE` was stored but did nothing, because Prisma's proxy sends `statement_timeout=0` with every connection, and that wins. The stored setting was removed again, and there is no `setup:db`. Prisma's own commands have no limit. Neither has the app once it uses the pooler, which refuses the setting and stops queries after 10 minutes.
- A full Free day is `{ left: 0, freeFull: true }`, a form of the existing `TooMany`, not a new `"free-full"` answer. Every caller already handled that shape.
- `take()` gets the transaction as an option and uses `db` otherwise, so `app/` still never imports the database.

Checked:
- `lint`, `typecheck`, `build`, `migration status`, `check:limits` (25 checks), `check:credits` (49), `check:jobs` (64), `check:sweep` (20), `check:delete` (36), `check:uploads` (23), `check:db` (30) and `audit:credits` (0 mismatches). `check:credits` and `check:jobs` also passed through the pooler.
- The principle: 20 Free workspaces at once on a pool of 5 gave exactly 5 jobs, 5 charges and a count of 5. The other 15 left no chat, job, charge or count.
- 20 polls at once during a pretend outage asked Cloudinary once.
- The app's client cancelled a 20 s sleep at 15 s, and its next query worked.
- The migration changed no row count.
- Browser, as Ada: each of the three messages, the Free one at 1440 and 390 px with "See plans". Nothing was saved or charged.

`check:jobs` failed once, while it ran beside three other checks: Cloudinary answered "Timeout waiting for parallel processing" to two settles of the same job, which counts as no answer (plan 12). It passed alone and in every later run.

Not tested: the real run. It needs about 22 image credits, and 4 are left. The saved id was proven with stand-ins, and saving it with real answers from Cloudinary. Also not tested: the "retry" and "16:9" messages in the browser.

Spent: 0 generations.

One prompt that would have produced this in one pass: "Count expensive requests in one Postgres table with a conditional upsert: 40 prompts an hour and 40 uploads a day per person, one look per late job per 30 s, and for Free 10 images a day per workspace and 50 for all, counted in the transaction that charges. Save Cloudinary's asset_id on Asset so starts need no lookup. Set statement_timeout in the app's connection string, because Prisma's proxy overrides a database default."

## What we learned

Count first, then do the expensive thing, and let one database statement do both the checking and the counting. When the count sits in the same transaction as the charge, a refusal needs no cleanup, because everything rolls back together.

A setting is only a claim until a new connection shows it. The query limit was stored without an error and still did nothing.
