# 19 · The rest of the security audit

Status: done

<!-- review → approved → done, or dropped. Only the user approves. -->

**Request:** "Write the plan", to close these findings of the 2026-12-22 security audit before launch: M2 (data left after deletion), M3 (unused uploads), M5 (nothing guards `main`), M6 (failures reach nobody), L1 (results at an address the user can work out), L3 (logs that can hold signed links) and L4 (addresses that skip the proxy). Number 18 stays free, because plan 17 already calls selling "plan 18".

## Goal

What AdMuse promises about deletion is true even when something goes wrong: a deleted person's photos and chats go, and so do photos nobody used. When the daily cleanup fails, doesn't run or finds a wrong credit total, the user gets an email. Nothing reaches `main` without passing lint, types and a build. Someone using AdMuse normally sees no difference.

## Out of scope

- **H2's Clerk settings** (bot protection, throwaway addresses). Plan 17, step 5, has them.
- **L5** (writing to a chat past 30 days), **L7** (test logins in a public repo, harmless while no public site uses the dev keys, which `check:launch` tests), **L8** (`tar`, development only) and **L9** (loading every chat). Dependabot will probably open a pull request for L8 once step 9 turns it on.
- A webhook from Clerk, and any new service or dependency.
- Signed image links that never expire.

## Decisions

Answered by the user:

- **GitHub sends the alert.** A daily GitHub job also calls the cleanup, and GitHub emails when a job fails. It is free, adds no service, and also notices a site that is down.
- **`main` takes pull requests only,** for everyone, the owner included. No reviewer is needed. Handoff notes go into the feature's pull request.

Defaults, for the user to change at review:

- **The sweep finds deleted people, not a webhook.** A webhook that fails or was never set up leaves data behind without a trace. Comparing our list with Clerk's every day also catches what was missed earlier, and it covers both halves of M2.
- **An unused photo goes after 24 hours.** An upload slot works for 1 hour, so a day leaves room for a tab left open. With a daily sweep, a photo lives at most about 2 days.
- **At most 5 workspaces are emptied per run.** It limits the damage of a mistake, and each one costs about 5 Cloudinary calls.
- **The result's address gets a code made from its id and `CLOUDINARY_API_SECRET`.** No new secret, no migration, and any process can still work it out.
- **`npm audit` runs on every pull request but doesn't block it.** A new advisory without a fix would otherwise stop an urgent repair.
- **A wrong credit total fails the run every day until it is fixed.** That is the point of it.

## Context

- Code: `lib/jobs/{sweep,run}.ts`, `lib/deletion.ts`, `lib/data/{deletion,audit,generations}.ts`, `lib/account/delete.ts`, `lib/cloudinary/{generate,delete,uploads,effects}.ts`, `app/api/cron/sweep/route.ts`, `app/profile/actions.ts`, `proxy.ts`, `scripts/{sweep,audit-credits,check-sweep,check-delete}.ts`.
- Builds on plans 05 (uploads), 12 (sweep, audit), 13 (deletion) and 17 (launch).
- Docs: `node_modules/next/dist/docs/app/api-reference/file-conventions/proxy.md` (matcher), [Vercel timers](https://vercel.com/docs/cron-jobs/manage-cron-jobs), [GitHub scheduled workflows](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule), [GitHub workflow emails](https://docs.github.com/en/actions/concepts/workflows-and-actions/notifications-for-workflow-runs).

**Checked on 2026-12-22, reading only:**

| Fact | What it means |
|---|---|
| Vercel doesn't retry a failed timer. It can miss a run, and then leaves no log | Only something outside Vercel can notice |
| GitHub emails about a scheduled job go to whoever created it. In a public repo, schedules stop after 60 days without activity | See Risks |
| Clerk returns 404 for a user or team that doesn't exist, and can look up 100 ids in one call | One call per 100 workspaces, then one per suspect |
| On development, all 3 workspaces with real Clerk ids still have their owner. The fourth is the `user_other` fixture | Made-up ids must never count as deleted people |
| Cloudinary holds 11 private photos under `admuse/`, and **2 of them belong to no chat**. There are no raw or video files | M3 is real, and small so far |
| A clean copy without `.env` builds with a made-up Clerk key and database address, and lint and types pass there | The GitHub check needs no secrets |
| Not checked: whether Cloudinary's raw and video addresses accept a photo's signature | Step 4 tests it. The fix covers them either way |

## Design

- **Principle:** delete only on proof that something is gone. No answer, an error or an empty answer is never proof.

### The daily sweep (M2, M3, M6)

`sweep()` runs these parts in order. Each has its own error handling, so Cloudinary being down can't stop the credit audit. All share the existing 240 s limit.

1. Settle late jobs, as today.
2. **New:** `auditCredits()`, and count the mismatches and the jobs more than a day late.
3. Delete old counters, as today.
4. Delete late pictures, as today.
5. **New:** empty workspaces whose owner is gone.
6. **New:** delete unused uploads.

It returns counts, plus the names of the parts that failed. The route answers 500 when a part failed, a credit total is wrong, or a job is more than a day late. The body still holds counts and part names only, never an id.

### Owners who are gone (M2)

`lib/account/gone.ts` gets the Clerk client passed in, like `lib/account/delete.ts`:

1. Read the workspace ids, and keep only those shaped like Clerk's: `user_` or `org_` and 27 letters or digits. Fixtures and the check scripts' people don't match.
2. [network call] Ask Clerk for them, 100 at a time.
3. **If Clerk knows none of them, stop.** That means the wrong keys, not that everybody left.
4. [network call] Ask for each missing one by itself. Only a 404 counts as gone.
5. `emptyWorkspace()` for at most 5. It already deletes images first and rows after, and can be repeated. "busy" waits for the next day.

`deleteAccountAction` also logs when its last cleanup answers "busy", which it ignores today.

### Unused uploads (M3)

1. [network call] List the private files under `admuse/`, for images, raw files and videos.
2. Keep those older than 24 hours that have no `Asset` row with their `publicId`, which is a unique column.
3. **If the database knows none of the listed files, stop.** That means the wrong database or Cloudinary account.
4. Look for the rows once more, then [network call] delete, up to 100 at a time.

Account deletion (`deleteImagesOf()`) also deletes raw files and videos with the owner's tag.

When either rule stops a part, it logs how many it left alone, and the run doesn't fail. A new site can be in that state honestly, for example with one photo and no chat yet.

`npm run sweep -- --list` prints what parts 5 and 6 would delete, and deletes nothing.

### The alert (M6)

`.github/workflows/daily-check.yml` runs once a day, a few hours after Vercel's timer, and by hand:

- It calls `/api/cron/sweep` with `CRON_SECRET` from GitHub's secrets, and fails on anything but a 200. That covers a failed part, a missing or different secret, and a site that is down.
- It prints the status code only, because logs of a public repo are public.
- It is skipped until the repository variable `SITE_URL` exists, so it stays quiet until launch.
- The sweep then runs twice a day. It is safe to repeat and to run beside itself (plan 12).

### The address of a result (L1)

`resultPublicId(id)` becomes `generations/<id>-<code>`. The code is the first 32 characters of HMAC-SHA256 over the id, with `CLOUDINARY_API_SECRET` as the key. The browser knows the id, but can't work out the code.

- `generationIdOf(publicId)` reads the id back for the sweep, and accepts addresses with and without a code. The sweep then deletes the address it found, not one it rebuilt.
- Finished ads keep working, because each `Asset` row stores its own `publicId`.

### Logs and the proxy (L3, L4)

- `reasonOf(error)` in a new `lib/log.ts` returns the message without URLs, at most 300 characters. Every `console.error` in `app/` and `lib/` uses it, and the three copies of that code go.
- When Cloudinary refuses or fails a generation, only its status and its own message are kept, not the whole answer.
- The matcher in `proxy.ts` gets `/studio/:path*` and `/profile/:path*`, so an address like `/studio/x.png` no longer skips Clerk.

### GitHub (M5)

- `.github/workflows/ci.yml` runs on pull requests and on `main`. The job `check` does `npm ci`, lint, typecheck and build on Node 24, with made-up values for the Clerk keys and the database. The job `audit` does `npm audit --omit=dev`.
- It may only read the repo, it gets no secrets, and its actions are pinned to a commit: `actions/checkout` v7.0.1 (`3d3c42e5aac5ba805825da76410c181273ba90b1`) and `actions/setup-node` v7.2.0 (`8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce`).
- Settings, changed with `gh`: a rule on `main` that needs a pull request and a green `check`, and refuses force pushes and deletion, with no exceptions. Dependabot alerts and security updates go on.

### Data

No migration. `docs/data-model.md` changes in its three lines about `generations/<id>`.

### Invariants

- **1, ownership:** the sweep reads every workspace, as it already does for late jobs. It returns counts only, and deletes under the workspace's own id.
- **2 and 4, credits and status:** unchanged. The audit only reads.
- **5, no transaction across a network call:** Clerk and Cloudinary are asked outside transactions, and `emptyWorkspace()` keeps its own order.
- **8, deterministic public IDs:** still holds. The address now depends on the id and the secret.
- **10, timeouts:** every new call goes through `withTimeout()`.

### Failure modes

| What happens | Result |
|---|---|
| Clerk is down or slow | Nobody is deleted. The part fails, and the email comes |
| Clerk's keys belong to another instance | Clerk knows none of the ids, so nothing is deleted |
| The database and Cloudinary account don't belong together | No file has a row, so nothing is deleted |
| Clerk's list leaves someone out by mistake | Asking for them alone finds them, so they stay |
| The server dies halfway through a workspace | Images went first, so the rows still name the rest. The next run finishes it |
| Someone uses a day-old photo just as it is deleted | The ad fails and is refunded. The second look at the rows makes this rare |
| `CLOUDINARY_API_SECRET` is changed | Finished ads are safe. An ad being made at that moment is refunded, and the sweep deletes its picture |
| GitHub Actions is down and a repair is urgent | The owner switches the rule off in GitHub's settings |

### Trade-offs

- **A daily comparison instead of a webhook.** Data can stay up to a day longer. In return there is no public endpoint to protect, and no lost event.
- **The GitHub job does the cleanup itself** instead of asking whether Vercel's timer ran. So it can't say that Vercel's timer is broken, but the work gets done anyway, and nothing has to store when it last ran.
- **A code from the existing secret instead of a random column.** A column would survive a changed secret, but needs a migration and a lookup wherever an address is built.

## Cost

No user action changes its price. The tests make no real images. They use Cloudinary's hourly calls, so run `check:delete` and `check:sweep` once or twice, not in a loop.

## Steps

Branch `feat/19-audit-fixes` from `main`. The repo is public and this plan describes open weaknesses, so commit it together with the fixes and push only after step 7.

- [x] 1. `lib/log.ts`, used everywhere. (check: an error with a signed URL in each of Cloudinary's two shapes prints without it, and no `console.error` in `app/` or `lib/` prints an error any other way)
- [x] 2. The proxy's matcher. (check: signed out, `/studio/x.png` and `/profile/x.png` go to `/sign-in`, and the pictures in `public/` still load)
- [x] 3. The address with a code. (check: `check:sweep`, `check:jobs` and `check:delete` pass, a late picture at an old address is still deleted, and an old ad still opens)
- [x] 4. Unused uploads, and account deletion for raw files and videos. (check: first upload a tiny text file and video with a photo's signature and note whether Cloudinary takes them. Then the cases under Verification)
- [x] 5. Owners who are gone, and the log line in `deleteAccountAction`. (check: the cases under Verification)
- [x] 6. The sweep in parts, the audit, the 500 and `--list`. (check: with Cloudinary refusing, the audit still runs and the route answers 500. With all well it answers 200)
- [x] 7. Run `npm run sweep -- --list` on development and show the user the result. **Ask before the first real run,** because it deletes the 2 unused photos. (check: afterwards the list is empty, and `check:uploads` passes)
- [x] 8. Both workflows, then ask to push and open the pull request. (check: `check` is green on it, a throwaway commit with a type error turns it red, and `daily-check` is skipped)
- [x] 9. **Ask, then change GitHub's settings:** the rule on `main` and Dependabot. (check: `gh` shows the rule active without exceptions, and a direct push to `main` of an empty commit is refused)
- [x] 10. One sentence in `/privacy`: a photo you upload but never use is deleted within a few days. Add to plan 17, step 7: set `SITE_URL` and `CRON_SECRET` in GitHub, run `daily-check` once with a wrong secret, and see the email arrive. Full verification, then close out.

## Files

- **Create:** `lib/log.ts`, `lib/account/gone.ts`, `.github/workflows/ci.yml`, `.github/workflows/daily-check.yml`.
- **Change:** `lib/jobs/{sweep,run,visit}.ts`, `lib/data/{audit,deletion}.ts`, `lib/cloudinary/{generate,delete,uploads,effects}.ts`, `lib/account/profile.ts`, `lib/{billing,senders}.ts`, `app/api/cron/sweep/route.ts`, `app/{profile,studio}/actions.ts`, `app/pricing/page.tsx`, `app/privacy/page.tsx`, `proxy.ts`, `scripts/{sweep,check-sweep,check-delete}.ts`, `docs/data-model.md`, `prompts/17-launch.md`.
- **Reuse:** `emptyWorkspace()`, `deleteImages()`, `auditCredits()`, `isGone()`, `withTimeout()`, `forgetOldCounts()`.

## Acceptance criteria

- WHEN a user or team no longer exists in Clerk THE APP SHALL delete its rows and images within a day, or on the first later run when it is busy or more than 5 wait.
- WHEN Clerk or Cloudinary doesn't answer, or knows nothing we know, THE APP SHALL delete nothing because of it.
- WHEN an upload is older than 24 hours and no chat uses it THE APP SHALL delete it at the next sweep, whatever its file type.
- WHEN a part of the sweep fails, a credit total is wrong or a job is over a day late THE ROUTE SHALL answer 500, after running the other parts.
- WHEN the daily GitHub job doesn't get a 200 GITHUB SHALL email the user.
- WHEN someone knows an ad's id THEY SHALL NOT be able to work out its public address.
- WHEN an error is logged THE LOG SHALL hold no URL.
- WHEN a change hasn't passed `check` in a pull request GITHUB SHALL refuse it on `main`.

## Verification

- `lint`, `typecheck`, `build`, `check:sweep`, `check:delete`, `check:jobs`, `check:uploads`, `check:credits`, `check:limits`, `audit:credits`. At most two or three at a time. Never `check:jobs` beside `check:sweep`. The sweep now audits, so don't run it beside `check:credits` either.
- **Proof of the principle (`check:sweep`),** with a stand-in for Clerk and only the script's own workspaces:
  - Clerk answers with an error: nothing is deleted.
  - Clerk knows nobody: nothing is deleted.
  - The list leaves someone out, but asking for them finds them: they stay.
  - One is really gone and one isn't: only the first is emptied, rows and images.
  - An id like `user_other` is never asked about.
- **Unused uploads (`check:sweep`),** in the script's own folder: an old unused one goes, a new one and one with a chat stay, and nothing goes when no file has a row.
- **With real Clerk (`check:delete`):** delete a throwaway person straight in Clerk, as the dashboard does, and see their chat and images go.
- **Browser at 1440 and 390 px:** `/privacy`, and the studio with an old ad.

## Risks and open questions

- **The sweep now deletes people's data by itself.** The rules above are there for that. `--list` shows what would go, and the first run on production should start with it.
- **A shared secret in one more place.** GitHub's secrets will hold `CRON_SECRET`. It only starts the sweep, and it can be changed at any time.
- **GitHub pauses the daily job after 60 quiet days,** and then no email comes. Check it whenever the project has been quiet.
- **GitHub's emails depend on a personal setting:** Settings, Notifications, Actions, "Only notify for failed workflows". The user checks it at step 8.
- **Not proven until launch:** the image model saving to the new, longer address (plan 17, step 6, makes a real image), and the email itself (plan 17, step 7). Only 4 image credits are left this month, too few for a real ad.
- **Cloudinary's own message could quote a prompt.** It is cut to 300 characters, but not filtered.
- The lock file was made on Windows and GitHub runs Linux. Step 8 shows whether `npm ci` minds.

## Result

Built on `feat/19-audit-fixes`, pull request #22. No migration and no new dependency.

- **The first real sweep** on development deleted the 2 unused photos and nothing else, and answered 200. The list is empty since.
- **Cloudinary refusing:** the audit and the other parts still ran, and the route answered 500 with `"failed":["late pictures","unused uploads"]`.
- **Real Clerk:** a person deleted straight in Clerk was found, and their chat, images and unused photo went. The other person kept everything.
- **Old ads:** all 21 results at addresses without a code still open.
- **Raw files and videos:** Cloudinary refuses them with a photo's signature ("Raw file format png not allowed"), because `allowed_formats` is signed. Deleting them is only a safety net.
- **GitHub:** a direct push to `main` was refused, for the owner too. Dependabot alerts and security updates are on.
- **Checks:** `check:sweep` (34), `check:delete` (40), `check:jobs` (74), `check:uploads` (23), `check:credits` (53), `check:limits` (25), lint, types, build and `audit:credits` (38 jobs, 0 mismatches) pass.
- **Spent:** no real images.

Differences from the plan:

- **A 404 from Clerk also needs its code `resource_not_found`** to count as gone. A wrong address can be a 404 too.
- **A raw file or video is unused even when a chat uses a photo of the same name,** because a chat only ever uses the image.
- **No throwaway commit.** The first CI run turned `check` red by itself: a fresh copy has no route types. `next typegen` now runs before the types check.
- **`lib/data/audit.ts` didn't change.** The sweep counts its findings.

Not tested:

- `daily-check` being skipped, because GitHub only runs a workflow like it from `main`. Look at it after the merge.
- An old ad in the studio itself. The browser was signed in as Nia, who has none, so the signed links were opened directly.
- The image model saving to the longer address, and the email. Both wait for the launch (plan 17, steps 6 and 7).

## What we learned

- Deleting on "not found" needs a second question: is the one answering the right one? Wrong keys and the wrong database both look like everybody left. So each rule first checks that the other side knows something we know.
- One error handler per part is what made the alert useful. Before, Cloudinary being down would have hidden a wrong credit total.
- A build that passes on a computer with an old `.next` folder proves little about a fresh copy. The first CI run found that in a minute.
