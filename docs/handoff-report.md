# AdMuse handoff report

Updated 2026-12-22. It is for a chat that has not seen this project. A fresh session needs only the first block, then the active plan.

## Next session

Rewrite this block at each handoff (see "Handing off" in `AGENTS.md`).

- **Branch:** `main`. No feature branch is open. Pull requests #1 to #20 are merged, and their branches are deleted.
- **Active plan:** none. Plans 01 to 16 are done. The last one is [upscaling](../prompts/16-upscaling.md).
- **Uncommitted work:** none.
- **Next step:** ask the user what to do next. Every planned feature is built, and "Before launch" below lists what is left. Separately, when image credits renew, make one new chat and one Edit (about 22 credits) and check that their `Asset` rows have a `providerAssetId`.
- **Waiting on the user:** a random `CRON_SECRET` (16 characters or more) in `.env`, and in Vercel at deploy. Until then the sweep route refuses every call, and `npm run sweep` does the same work by hand.
- **At deploy:** the timer in `vercel.json` runs daily, because Vercel's free plan allows no more. Change it to every 10 minutes on the paid plan, and look at the first run in Vercel's logs.
- **Billing:** the user tried it and confirmed it works, on Clerk's dev instance with test payments. Production is not set up.
- **Before launch:** turn off the option that lets users delete their own accounts in Clerk's production instance, because Clerk's own button skips our cleanup. It is off in development, and `npm run check:delete` checks it. Also check that Clerk Billing supports the country of the user's Stripe account. Clerk's docs list Brazil, India, Malaysia, Mexico, Singapore and Thailand as unsupported, 3D Secure cards as failing, and no tax handling. Create the plans in the production instance and run `npm run check:billing` with its keys. Vercel's free plan is for non-commercial use, so selling plans needs its paid plan. From plan 14: in Clerk's production instance, turn on bot protection and block disposable addresses and subaddresses. Set `FREE_IMAGES_PER_DAY` to fit the Cloudinary plan, which needs its own paid account, because 500 Admin API calls an hour are shared. Decide on `DATABASE_URL_POOLED` (see plan 14's risks). From plan 15: write privacy and terms pages and link them in the landing page's footer.
- **Test accounts:** Ada is on Pro (test card, bought 2026-12-22), and "Sole Studio" is unpaid. Buy again with "Pay with test card" in the checkout window.
- **Failed approaches:** for headlines, built-in Montserrat for Cyrillic, Noto Sans SC, and a raw `@` in a font name. See plan 09's Result.
- **Checks not yet run:** see "Not tested" in plans 08 to 16. Run the database checks at most two or three at a time, because five at once use up its connections.
- **If the account menu shows a huge picture and icons:** the dev server is serving an old `globals.css` without Clerk's styles (see "Stale dev CSS" in `AGENTS.md`). Production builds were never affected.
- **Budget:** 4 Cloudinary image credits are left this month, too few for an Edit (8) or a prompt (14). Fills, upscales, Background and Remove use plan credits instead.

## Summary

AdMuse is an AI product ad studio. A signed-in user uploads a product photo, describes an ad, and gets AI-made variations to pick from.

**Working today:** sign in, upload a product photo, send a prompt, get real ads from Cloudinary (2 on Free, 4 on Pro and Team), retry a failed one, and choose one. The user can then edit it, replace its background or remove something from it. Each change saves a new version, and the user can go back to any version and continue from there. Chats are saved. An ad can carry a headline, be shown at 1:1, 4:5 or 16:9, and be downloaded at each size. Anyone can compare the plans on `/pricing`, a person can buy Pro and a team's admin can buy Team, and the open workspace's plan sets its limits. Payments are still test payments. Visitors get a landing page at `/`. On Pro and Team, an ad can also be upscaled to 4096×4096, or 3840×2160 at 16:9. Plans 01 to 16 are merged. Ads whose server died are finished or refunded on the next studio visit, or by a daily timer once deployed. In a team, people share chats, and each prompt shows who sent it.

**Not built yet:** nothing that was planned. See "Not finished" for smaller gaps.

**Biggest risk:** Clerk Billing may not support the country the user sells from. See "Before launch" above.

## Where things are

- Repository: https://github.com/StrawHat-Luffyyy/Admuse
- Local folder: `D:\Projects\Admuse\muse`. The parent `D:\Projects\Admuse` is not a git repository.
- Pull requests #1 to #20 are merged.

If you can open the repository, these hold the detail:

1. `AGENTS.md`: the rules, design invariants, known gotchas and workflow. It is the source of truth.
2. `CLAUDE.md`: the current state and test accounts.
3. `docs/data-model.md`: the agreed database design. Read it before touching data.
4. `prompts/01` to `prompts/15`: one plan per feature. For a finished one, read from `## Result`.

## Stack

| Area | Choice |
|---|---|
| App | Next.js 16.5.1 (App Router, Cache Components on), React 19.3.1, TypeScript |
| Styling | Tailwind 4.3.3, cva, `cn()`, lucide-react icons, Space Grotesk and Inter |
| Sign-in | Clerk (`@clerk/nextjs` 7.15.0), dev instance "Muse" |
| Database | Prisma Postgres, Prisma 8 release candidate (CLI rc.43, `@prisma/orm-*` rc.28) |
| Images | Cloudinary (SDK 2.12.0) for storage, delivery and generation |
| Validation | zod 4.6.7 |

Use Node 24. Prisma 8 differs a lot from Prisma 7: there is no `PrismaClient`, and queries go through `db.orm`.

## What was built

| Plan | Result | Pull request |
|---|---|---|
| 01 Design system | Tokens in `app/globals.css`, components in `components/ui/`, and a `/design-system` page that returns 404 in production | #1 |
| 02 Studio | `/studio` and `/studio/[chatId]`: chat list, conversation, preview, four image states, phone layout | #2, #3 |
| 03 Sign-in | `/sign-in`, `/sign-up`, `proxy.ts`, account menu. Email and password, Google, Apple | #4 |
| Data model | Design session that agreed seven tables (plan 14 added an eighth, RateLimit) | #5 |
| 04 Database | One `init` migration. The studio reads and writes Postgres | #6 |
| 05 Uploads | Private product photos, uploaded straight from the browser | #7 |
| 06 Real ads | Two ads per prompt, live status, retry | #8 |
| 07 Edits | Edit, Background and Remove on the selected ad, with linked versions | #9 |
| 08 Teams | Clerk organizations: create, invite, accept and switch from the account menu, shared chats, and sender names on prompts | #10 |
| 09 Headline and sizes | A headline drawn on the ad, a smart 4:5 crop, one stored 16:9 fill per ad, and named downloads | #11 |
| 10 Pricing page | Free, Pro and Team on `/pricing`, drawn from `lib/plans.ts` | #13 |
| 11 Billing | Clerk checkout for Pro and Team, monthly limits, charges and refunds, 720 px and 30 days of chats on Free | #14 |
| 12 Failure handling | Late jobs settled on a visit and by a daily timer, late pictures deleted, and a credit audit | #16 |
| 13 Profile and deletion | `/profile`, delete chat and delete account, images first and Clerk last | #17 |
| 14 Abuse limits | Hourly and daily limits, daily caps on Free, and a query time limit | #18 |
| 15 Landing page | `/` for visitors, with `robots.txt` and `sitemap.xml` | #19 |
| 16 Upscaling | One stored 4096 px picture per ad (3840×2160 at 16:9) on Pro and Team, for 1 generation | #20 |

## How it works

**Access.** `proxy.ts` sends signed-out visitors to `/sign-in`, except on `/sign-in`, `/sign-up` and `/pricing`. The real check is `requireWorkspace()`, which runs in every studio page, action and route. `/pricing` uses `getWorkspace()`, which returns null for visitors. Both return the open workspace, a person or a team, and every data function filters by that `workspaceId`. A chat from another workspace looks the same as a missing one.

**Data.** The tables are Workspace, Chat, Message, Asset, Generation, UsagePeriod and CreditEntry. Components never touch the database: they get typed props, and queries live in `lib/data/`.

**Upload.** The server picks a private path and signs it, and the browser sends the file straight to Cloudinary. When the user presses Generate, the server asks Cloudinary whether the file really is that user's photo before saving anything.

**Generation.**

1. One transaction saves both messages and the `queued` Generation rows (2 on Free, 4 on Pro and Team), and charges them if the month has room.
2. After the response is sent, `lib/jobs/run.ts` claims each job and starts it in Cloudinary once. It never sends a start twice, because that could pay twice.
3. It checks every 2 seconds. A finished image is made private and saved as an Asset at `generations/<generationId>`.
4. The open chat polls a status route every 2 seconds and refreshes when something changes.
5. If the server dies, the job is settled after its 120-second deadline by whoever comes first: any studio page of that workspace (`lib/jobs/visit.ts`), the open chat's status route, or the daily sweep (`lib/jobs/sweep.ts`). It is finished if its picture exists and refunded if not, or an hour later if Cloudinary can't say.

**Plans.** Clerk puts the plan in the session token, and `lib/entitlements.ts` turns it into numbers from `lib/plans.ts`. An unpaid team gets 0. Charges are one conditional update of `UsagePeriod.used` plus a `CreditEntry` per job, and a failed job is refunded in the transaction that fails it.

**Edits.** Pressing Edit, Background or Remove changes what the prompt field does, and nothing is made until the user sends. Each edit is one job in the same queue and makes one image. `lib/actions/` maps each pill to its cost and what Cloudinary is sent.

| Pill | Engine | Measured time | Cloudinary cost |
|---|---|---|---|
| Edit | The image model, with the ad and the product photo as references | 26 s (one run) | 8 image credits |
| Background | The `gen_background_replace` effect (beta) | 13 to 15 s | about 0.23 plan credits |
| Remove | The `gen_remove` effect | 7 to 9 s | about 0.05 plan credits |

Upscale is not a pill, but it uses the same queue. It runs the `upscale` effect in about 6 s for about 0.1 plan credits.

Image credits and plan credits are separate monthly quotas. Effect results are stored private from the start. User text for an effect is reduced to plain words in `lib/actions/effect-text.ts`, because characters such as `/` and `,` are commands there.

**Versions.** An edit is a new Asset with `parentId` (the version it came from) and `rootId` (the original ad). Nothing is overwritten. Going back only changes `Chat.selectedAssetId`. A finished edit is selected only if its source is still selected. The strip under the preview lists the versions.

**Sizes and headlines.** 1:1 and 4:5 are signed URLs, cut on delivery. 16:9 is made by AI once, after the user presses Extend, and stored as a `fill` Asset under its ad. The headline is text on the ad's Asset, drawn over any size by the URL, so changing it is free. `lib/cloudinary/render.ts` builds these URLs. An upscale is one stored `upscale` Asset for each picture, so 1:1 and 4:5 share one and 16:9 has its own.

**Model.** The default is `gpt-image-2.6-flare-edit`. `IMAGE_MODEL` can switch to another model listed in `lib/cloudinary/image-models.ts`; the others have not been tested. The default was measured at 18 to 19 seconds and 7 image credits per ad, so 14 per prompt on Free and 28 on Pro and Team.

## Not finished

| Item | Current behavior |
|---|---|
| Home page `/` | The landing page. `proxy.ts` sends signed-in people to `/studio` |
| Renaming chats | Not built |
| A user or team deleted in Clerk's dashboard | Our rows and images stay, because no webhook listens for it |
| Alerts for a failed sweep or audit | Nobody is told. Look at Vercel's logs, or run `npm run audit:credits` |

## Risks

- **The timer has never run on Vercel.** Only its route and `npm run sweep` are proven. A studio visit settles that workspace's jobs either way.
- **Little Cloudinary quota left.** 46 of 50 free monthly image credits are used. The remaining 4 cover neither an Edit (8) nor a new prompt (14 on Free, 28 on Pro and Team). Fills, upscales, Background and Remove use the plan quota instead (about 2.5 of 25 credits used).
- **Uncharged jobs already exist.** Ads and edits made before plan 11 have no charge and get no refund. The audit skips them by date (`BILLING_SINCE`).
- **Remove can't tell when it finds nothing.** Cloudinary returns the same picture and reports success, so the user gets an identical version. Detecting it needs an image library.
- **Background can keep small props.** One coffee bean stayed in a test.
- **Signed image links do not expire.** Anyone given one can open that image until it is deleted.
- **Brief public window.** Cloudinary stores each result of the image model (Generate and Edit) as public at an unguessable address until the app makes it private. One that arrives after its deadline stays public until the next sweep deletes it.
- **Shared Cloudinary account.** Other projects use it, so do not rely on or change account-wide settings.
- **Cloudinary allows 500 admin calls an hour, for every project on the account.** Deleting a chat uses 2 and an account about 5. Past the limit, deletions fail and ask the user to try again. Four runs of `npm run check:delete` in an hour can reach it.
- **Prisma 8 is a release candidate.** Keep the versions pinned.

## Checks

Run on 2026-12-22 during plan 14: every check in its Result passes, with the new `check:limits` (25 checks). Run on 2026-12-20 during plan 13: `check:delete` passes all 36 checks. Don't run `check:jobs` beside `check:sweep`. Also passing: `lint`, `typecheck`, `build`, `check:sweep` (16 checks), `check:credits` (49), `check:db` (28), `check:jobs` (64) and `audit:credits`. Last run in plan 11, also passing: `check:billing`, `check:uploads` (23) and `check:render`. Don't run the audit beside `check:credits`, which damages its own made-up rows.

`check:provider -- --yes` makes one paid image. Add `--action=background`, `remove`, `fill` or `upscale` to test an effect. Background and Remove passed in plan 07, and Upscale in plan 16. The Generate version last passed in plan 06, and the script has changed since.

Plan 07 was also tried in the browser as the test user, at 1440 and 390 px, with one real edit of each kind.

Never tested: a generation start or an effect that times out with an unknown outcome, pressing Try again on a failed edit in the browser (`check:jobs` covers its logic), Cloudinary's content check blurring an effect's result, the Cloudinary quota running out, a task Cloudinary itself reports as failed, and photos over 25 megapixels. There is no test runner; the `check:*` scripts are the tests.

## Running it

```powershell
npm install
npm run dev
```

It needs a `.env` with the names listed in `.env.example`. Never paste its values into a chat. New accounts start with no chats. To add sample chats, run `npx tsx prisma/seed.ts <clerkUserId>`. Sample chats cannot generate or edit ads, because their images are not in Cloudinary.

## How to work on this project

- Anything bigger than a small fix gets a plan in `prompts/NN-name.md`, and no app code is written until the user approves it. It is then built in a fresh session by default.
- Ask before adding a dependency, changing the schema, deleting data, deploying, or going over a plan's generation budget.
- Build UI from the existing tokens and components. Check it at 1440 px and 390 px.
- Never edit an applied migration.
- Use the installed package docs, especially for Next.js 16, Prisma 8 and Clerk 7.
