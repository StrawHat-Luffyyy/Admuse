# 12 · Failure handling

Status: done

<!-- review → approved → done, or dropped. Only the user approves. -->

**Request:** "switch to main and plan failure handling with me and also remove unnecessary branches." The design was then agreed question by question and approved with "Approve, write it".

## Goal

Nobody stays charged for an ad they never got. If the server dies in the middle of a job, the next visit to the studio finishes or refunds it, and a daily timer does the same for workspaces nobody visits. The timer also deletes pictures that arrived after their refund. `npm run audit:credits` proves the credit numbers add up.

## Out of scope

Deleting chats, accounts or teams and their webhooks, a durable job queue, retrying a failed ad automatically, telling people about a refund by email or notification, alerts when a sweep or audit fails, running the audit on a timer, and deploying. No schema change and no new dependency.

## Decisions

Answered by the user:
- **A visit and a timer both settle stuck jobs.** A visit makes the credits right for the person looking. The timer covers everyone else. Both call the same code.
- **A late picture is deleted.** The refund and "Try again" stay true, and status only moves forward. We accept paying Cloudinary for a picture nobody sees.
- **Late pictures are found by asking Cloudinary** what is still public under `generations/`, not by a new column. Late Background, Remove and 16:9 pictures are private from the start, so they are not found and take up a little storage.
- **The timer runs daily now and every 10 minutes after launch.** Vercel's free plan refuses a schedule of more than once a day. Its terms also limit it to non-commercial use, so selling plans needs the paid one.
- **The audit only reports.** A mismatch is a bug, and fixing the number would hide it.
- **If Cloudinary can't answer, refund once the job is 1 hour past its deadline.** Before that, leave the job and ask again later.
- **A visit waits up to 5 seconds** for overdue jobs, so the credits and ads are right on first sight. After that it shows the old numbers, and the work finishes in the background.

Defaults:
- `npm run sweep` runs the timer's code by hand.
- One run settles at most 50 jobs, oldest first, 5 at a time. Each needs at most two Cloudinary calls of 10 s, so a run stays under Vercel's 300 s. Old jobs can't block the list, because after an hour they are failed whatever Cloudinary says.
- One visit settles at most 10 jobs.
- The sweep logs counts and job ids only, never prompts, names or URLs.

## Context

- Code: `lib/jobs/run.ts` (`settleJobs()`), `lib/data/generations.ts` (`failJob()` refunds, `overdueOf()`, 120 s deadline, 10 s grace), `lib/cloudinary/generate.ts` (`claimResult()`), `proxy.ts`, `app/studio/**`, and the two status routes.
- Docs: Next.js `after` (bundled, `app/api-reference/functions/after.md`): it is best effort, works in Server Components, and can't read cookies or headers there. Vercel: https://vercel.com/docs/cron-jobs/usage-and-pricing, https://vercel.com/docs/cron-jobs/manage-cron-jobs (the same run can fire twice, a failed run isn't retried, `CRON_SECRET` arrives as a bearer token), https://vercel.com/legal/terms (section 4).
- Plans 06 (jobs and deadlines) and 11 (charges and refunds).
- Measured on 2026-12-20, reading only: 35 jobs and 3 monthly counters with 0 mismatches. 21 jobs have no charge. 5 charged sample jobs of Ada's have been stuck since October, in chats Free hides, so opening the chat can't settle them. Cloudinary has 0 public leftovers, and its 18 private pictures all belong to finished jobs.

## Design

- **Principle:** make the cleanup safe to repeat, then it doesn't matter who runs it, or how often.
- **Data:** nothing added. The index `(status, deadlineAt)` was made for this query in plan 04.

### Settling one job

`settleJob()` in `lib/jobs/run.ts` stays the only way to finish a late job. It gains the last branch:

```text
overdue job (queued or running, 10 s or more past its deadline)
  [network call] ask Cloudinary for generations/<id>
    found            -> [transaction] complete it, keep the charge
    not found        -> [transaction] fail it and refund
    no answer
      under 1 hour   -> leave it
      1 hour or more -> [transaction] fail it and refund
```

The database's clock decides the hour, in the same `UPDATE` that fails the job. The two status routes get this rule too, because they already call `settleJobs()`.

### A visit

`settleVisit(workspaceId)` in `lib/jobs/visit.ts`, wrapped in React's `cache()` so the header, the chat list and the page share one run per request:

1. Read the workspace's overdue job ids. With none, which is almost always, stop here.
2. Settle them, and wait at most 5 s.
3. Not done in time: hand the same promise to `after()` and go on.

The studio layout's header and chat list, and both studio pages, await it after `requireWorkspace()` and before reading anything. It never throws, so a cleanup problem can't break the page.

### The timer

`GET /api/cron/sweep`, called by Vercel from `vercel.json` (`0 3 * * *`), with `maxDuration = 300`. `npm run sweep` calls the same `sweep()` in `lib/jobs/sweep.ts`:

1. Read up to 50 overdue jobs of every workspace, oldest first, each with its own `workspaceId`.
2. Settle them, each scoped by its own workspace.
3. List public images under `generations/`, page by page.
4. Delete a picture only if its name is the id of a `failed` job here. Ids we don't know are left alone, because other projects and environments can share the account.

It answers with counts: settled, left for later, pictures deleted, unknown pictures seen.

### The audit

`npm run audit:credits` reads only, in one snapshot so a charge in progress can't look like a mismatch. It exits with an error if it finds any of these:
- A month where the ledger's sum isn't the counter, including a ledger with no counter.
- A job with no charge, unless it was made before billing. The cut-off is a constant in the script, set from the newest uncharged job.
- A failed job with a charge and no refund, or a refund on a job that didn't fail.
- A charge or refund that isn't the job's cost, or is in another month.

It also lists jobs more than a day past their deadline, because then the timer isn't running.

### Invariants

- **1, ownership:** the sweep is the one caller that reads jobs of every workspace. It reads only ids, returns only counts, and every write still names the job's own workspace.
- **"Every route starts with `requireWorkspace()`":** the timer has no user, so this route checks `CRON_SECRET` first instead. It compares in constant time, answers 401 on any mismatch, and also when the secret isn't set. `proxy.ts` lets exactly this path through. This exception needs a line in `AGENTS.md`.
- **2 and 4, refunds and status:** unchanged. `failJob()` refunds only if it changed the status, so a visit, a timer and a poll at once refund once.
- **5, no transaction across a network call:** Cloudinary is asked between transactions.
- **10, timeouts:** every call already has one. Deleting is safe to repeat. Nothing here starts a paid task.

### Failure modes

| What happens | Result |
|---|---|
| The server dies during a sweep | Finished jobs stay finished. The rest wait for the next visit or run. |
| The timer fires twice, or beside a visit | Each status change has one winner, so each job is refunded once. |
| The timer is missed | Nobody who visits notices. Late pictures stay public a day longer. |
| Cloudinary is down | Jobs wait, then are refunded an hour past their deadline. Deleting waits for the next run. |
| The picture exists but Cloudinary was down for an hour | Refunded, then found as a late picture and deleted. |
| A picture is deleted while its job is still running | Can't happen. Only a job already marked failed qualifies, and failed is final. |
| `CRON_SECRET` is missing | Every call gets 401, and the audit lists the old stuck jobs. |

### Trade-offs

- **Two triggers instead of a durable queue** (such as Vercel's Workflow). A queue would also survive a crash, but it is a new service and dependency for something that should be rare.
- **Writing during a page render.** A render should normally only read. Here it is the simplest way to show the right number at first sight, it runs only when a job is stuck, and it is safe to repeat.
- **The header's credits can lag on a move between chats.** Next.js keeps the layout, so only a full load or a refresh redraws the pill.
- **One extra database read** on each studio page, on an index.

## Cost

0 generations. Tests use made-up jobs. One check uploads a small picture as a pretend late result and deletes it. Cloudinary's Admin API allows 500 calls an hour here, and a sweep needs one to list, plus up to two per stuck job.

## Steps

Branch `feat/12-failure-handling`, cut from `main`.

- [x] 1. The 1 hour rule in `settleJob()`, and reading overdue jobs for one workspace or all of them. (check: `npm run check:sweep` covers found, not found, no answer early, and no answer after an hour)
- [x] 2. `settleVisit()`, in the studio layout and pages. (check: a stuck made-up job is refunded by opening `/studio`, and a slow Cloudinary doesn't hold the page past 5 s)
- [x] 3. `sweep()` and `npm run sweep`, with late pictures. (check: a pretend late picture is deleted; those of a running job and an unknown id stay)
- [x] 4. The route, `proxy.ts`, `vercel.json` and the name in `.env.example`. (check: 401 with no secret, a wrong one, and none set; 200 with the right one; nearby paths still go to sign-in)
- [x] 5. `npm run audit:credits`. (check: passes on the real data, and fails on each kind of damage, made inside a transaction that is rolled back)
- [x] 6. Full verification, docs and close out.

## Files

- **Create:** `lib/jobs/sweep.ts`, `lib/jobs/visit.ts`, `app/api/cron/sweep/route.ts`, `scripts/sweep.ts`, `scripts/audit-credits.ts`, `scripts/check-sweep.ts`, `vercel.json`.
- **Change:** `lib/jobs/run.ts`, `lib/data/generations.ts`, `lib/cloudinary/generate.ts` (list and delete leftovers), `app/studio/layout.tsx`, `app/studio/page.tsx`, `app/studio/[chatId]/page.tsx`, `proxy.ts`, `package.json`, `.env.example`, `docs/data-model.md`.
- **Reuse:** `settleJobs()`, `claimResult()`, `failJob()`, `withTimeout()`, `resultPublicId()`.

## Acceptance criteria

- WHEN someone opens any studio page with an overdue job THE APP SHALL finish or refund it, also when its chat is hidden by their plan.
- WHEN a visit, the timer and a poll settle the same job at once THE APP SHALL refund it once.
- WHEN Cloudinary can't answer THE APP SHALL refund the job once it is an hour past its deadline, and not before.
- WHEN a picture arrives after its job failed THE APP SHALL delete it on the next sweep, and leave pictures it doesn't know.
- WHEN the sweep route is called without the right secret THE APP SHALL answer 401 and change nothing.
- WHEN the credit numbers don't add up THE AUDIT SHALL say where, fail, and change nothing.

## Verification

- `npm run lint`, `typecheck`, `build`, `check:sweep`, `check:jobs`, `check:credits`, `check:db`, `audit:credits`.
- **Proof of the principle (`check:sweep`):** 20 settles of the same charged job at once, from all three triggers, give one refund, and the counter returns to where it was.
- **The real case:** Ada's 5 stuck October jobs. Run the audit, open `/studio` as Ada, and check that the 5 are failed, October drops from 9 to 4 with 5 refunds, December stays at 3, and the audit passes before and after.
- **Browser:** `/studio` and one chat at 1440 and 390 px with no stuck jobs, to see that nothing changed.

## Risks and open questions

- **The secret is yours to add.** Put a random `CRON_SECRET` of at least 16 characters in `.env`, and in Vercel at deploy. The checks set their own for the test.
- The timer itself can't be tested until the app is deployed on Vercel. Before that, only the route and `npm run sweep` are proven.
- Not decided: who hears about a failed sweep or audit. For now someone has to look at Vercel's logs or run the audit.
- Settling Ada's sample jobs changes the sample data for good. Her "Sneaker Launch" chat and one other lose their "making" state. `/design-system` still shows that state.

## Result

Shipped as planned. Opening any studio page finishes or refunds the workspace's late jobs, `/api/cron/sweep` does it daily for every workspace and deletes late pictures, and `npm run audit:credits` reports any credit that isn't explained.

Differences from the plan:
- Step 5 was built before step 2, so the audit could run before any code that settles Ada's stuck jobs.
- Two files were added: `lib/data/audit.ts` holds the audit's query, so `check:credits` can test it on damaged data, and `lib/cloudinary/delete.ts` holds the delete, so account deletion can reuse it.
- The audit is one SQL statement. Postgres gives one statement one snapshot, so it needs no transaction.
- The damage tests are in `npm run check:credits`, not in the audit script.
- `lib/jobs/run.ts` now logs the Upload API's messages, without URLs. Before, they showed as "unknown error".

Checked:
- `lint`, `typecheck`, `build`, `check:sweep` (16 checks), `check:jobs` (64), `check:credits` (49), `check:db` (28) and `audit:credits` (35 jobs, 3 counters, 0 mismatches).
- The principle: 20 settles of one charged job at once, from all three triggers, gave one refund, and the counter went back to where it was.
- The real case: the audit passed with 5 stuck jobs listed. Opening `/studio` as Ada failed all 5 with 5 refunds, October went from 9 to 4, December stayed at 3, and the audit passed again with nothing listed.
- A slow Cloudinary (a local stand-in that takes 7 s per answer): the page arrived in 5.3 and 5.6 s, and the job was refunded behind it, about 12 s after the visit. One visit asked Cloudinary once, though three parts of the page wait for it. Without a stuck job the page took 0.4 s.
- The route: 401 with no secret, a wrong one, one without `Bearer`, one in the query, and with none set on the server. 200 with the right one. `/api/cron`, `/api/cron/sweep/x` and `/api/cron/sweeper` still go to sign-in.
- `/studio` and one chat at 1440 and 390 px look as before, with no console errors.

Not tested: Vercel calling the route on its schedule (needs a deploy), a real picture arriving late (a pretend one was used), and more than one page of public pictures.

Spent: 0 generations.

One prompt that would have produced this in one pass: "Settle overdue jobs with one function that is safe to repeat, call it from studio renders (shared with cache(), 5 s at most, the rest in after()) and from a daily route behind CRON_SECRET, refund after an hour without an answer by the database's clock, delete public pictures whose job failed, and write a read-only audit of the ledger as one SQL statement."

## What we learned

When a cleanup is safe to repeat, it doesn't matter who runs it. The visit, the timer and the poll need no lock between them, because `failJob()` already lets only one caller change the status.

Cloudinary works on one picture name at a time. Of 20 calls at once for the same one, most got "Timeout waiting for parallel processing". That says nothing about the picture, so it has to count as no answer, never as not found. It may also explain the failure with no message in plan 11.

Build the check before the code that changes its evidence. The audit came first because the stuck jobs could be settled only once, and the browser pane was already signed in as Ada.
