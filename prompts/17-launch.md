# 17 · Launch as a free beta

Status: approved

**Request:** "write plan 17 for the before launch list"

## Context

Every planned feature is built, but nothing is deployed. There is no Vercel project, and Clerk, Postgres and Cloudinary have only a development setup. "Before launch" in `docs/handoff-report.md` lists what is missing, collected from plans 11 to 15. This plan turns that list into ordered steps, and says who does each one.

## Goal

Anyone can sign up on AdMuse's own domain and use the Free plan. Nobody can pay yet, and every page says so honestly.

## Out of scope

- **Selling Pro and Team.** That is plan 18, once the Stripe country is known (see Risks).
- Sign in with Apple, a second payment provider, analytics, email alerts for a failed sweep or audit, and a webhook for accounts deleted in Clerk's dashboard.
- Moving test users or test ads. Production starts empty.

## Decisions

Answered by the user:

- **A free beta first.** It tests production with little money at risk.
- **Stripe country unknown,** so payments stay off and nothing waits for them.
- **The user buys a domain.** Clerk refuses `*.vercel.app` in production.
- **Claude drafts the privacy policy and terms,** and the user reviews them, ideally with a lawyer.

Defaults picked:

- **One switch for selling.** A new `salesOpen()` is true on Clerk's test keys, and in production only with `SALES_OPEN=true`. Forgetting it means nothing is sold, which is the safe mistake.
- **Prices stay visible.** Pro and Team show "Coming soon" in place of a button, and links that suggest upgrading disappear.
- **No new teams in the beta,** because a team can't make ads without the Team plan. Organizations stay on in Clerk, since our deletion code asks about them. Only creating one is turned off.
- **Google and email sign-in, no Apple.** Apple needs an Apple Developer account.
- **Sign-up is invite only until the last step.** The live site can then be tested before the public gets in.
- **A separate database and a separate Cloudinary account for production.** Tests can't touch real people's data, and the 500 calls an hour are no longer shared with other projects.
- **Singapore for both.** The code runs in Vercel's `sin1`, next to a database in `ap-southeast-1`. Vercel's default is Washington, and each page makes several queries. If most users will be elsewhere, say so before step 6.
- **The main address has no `www`.** `lib/site.ts` uses the shortest production domain, so `www` must redirect to it.
- **Only `main` deploys.** Other branches would need their own keys and database.
- **`DATABASE_URL_POOLED` stays empty.** Prisma's issue is still open, with no fix shipped.
- **`FREE_IMAGES_PER_DAY` starts at 20.** It is the ceiling on what the beta can cost.

## Findings

Checked on 2026-12-22.

| Finding | What it means |
|---|---|
| Cloudinary's free plan has 50 image credits a month, and one ad uses about 7 | **About 7 ads a month for everyone together.** Even a free beta needs a paid plan |
| A larger image credit quota needs a paid Cloudinary plan. Plus is $99 a month ($89 billed yearly), with 2,000 Admin API calls an hour | Bought in step 9, not before |
| Vercel's terms limit Hobby to "personal or non-commercial use". Pro is $20 a month | A product that will be sold shouldn't open on Hobby. Testing first is fine |
| Vercel refuses to deploy a timer that runs more than daily on Hobby | The 10 minute sweep comes with Pro, in step 9 |
| Clerk needs a domain you own and DNS records, which can take up to 48 hours | Buy the domain first |
| Clerk doesn't copy sign-in connections, and Google needs its own credentials. An unpublished Google app allows 100 test users | Publish the Google app before opening |
| Blocking disposable addresses, blocking subaddresses and bot protection are on every Clerk plan | No paid Clerk plan is needed |
| Clerk Billing still excludes Brazil, India, Malaysia, Mexico, Singapore and Thailand. Cards that need 3D Secure fail, and it handles no tax | For plan 18 |
| **Risk in our code:** `stopPaying()` in `lib/account/delete.ts` accepts only a 404 from Clerk. What Clerk answers when billing is off is unknown | Deleting an account could fail in production. Step 8 tests it before anyone is let in |

Sources: [Clerk production](https://clerk.com/docs/guides/development/deployment/production), [Clerk on Vercel](https://clerk.com/docs/guides/development/deployment/vercel), [Clerk Billing](https://clerk.com/docs/guides/billing/overview), [Clerk legal consent](https://clerk.com/docs/guides/secure/legal-compliance), [Google sign-in](https://clerk.com/docs/guides/configure/auth-strategies/social-connections/google), [Vercel timers](https://vercel.com/docs/cron-jobs/usage-and-pricing), [Vercel terms](https://vercel.com/legal/terms), [Cloudinary plans](https://cloudinary.com/pricing/compare-plans), [Prisma's issue](https://github.com/prisma/orm/issues/30275).

## Design

**Principle:** make the risky switch last, and make it easy to turn back. Code, accounts and tests come first behind a closed door. Opening is one setting in Clerk.

**Selling switch.** `salesOpen()` lives in a new `lib/sales.ts`.

- `lib/limits.ts` sets `canUpgrade` only when it is true. That already controls the Upgrade and See plans links in the studio.
- The refusal text drops "or upgrade to make yours now".
- `PlanAction` shows "Coming soon" for Pro and Team, also to visitors.
- The upscale row is hidden on Free, because there is no plan to point at.
- The remaining links are in `chat-sidebar.tsx`, `chat-not-found.tsx` and `/profile`, and the landing page's plan strip gets a "Coming soon" label.

**Legal pages.** `/privacy` and `/terms` are static, public and in the sitemap. The two copies of the footer become one `components/site-footer.tsx`, with links to both. The operator's name, contact address and country are constants in `lib/site.ts`, so each is filled in once. The privacy draft must say what the app really does:

- Clerk holds the name, email, password and sign-ins. Postgres holds prompts, chats, headlines and usage. Cloudinary holds photos and ads, and passes the photo and prompt to an AI model. Vercel keeps request logs.
- Cookies are only for signing in. There is no analytics.
- Links to images don't expire until the image is deleted.
- Deleting an account deletes its chats and images. Rate limit counters stay for about 2 days.

**Protection added to the app:** `authorizedParties` in `proxy.ts` (only in production), and three headers in `next.config.ts`: no framing by other sites, `nosniff`, and a strict referrer policy.

**A new check,** `npm run check:launch -- https://<domain>`. It needs no secrets and only reads public addresses. It fails when:

- a page answers with the wrong status, or `/design-system` is reachable
- the sweep route answers anyone without its secret
- robots, sitemap or preview tags name another address, or `www` doesn't redirect
- the page carries Clerk's test key
- Clerk's public settings differ from step 5's list, including its own "Delete account" button being on
- a legal page still has an unfilled gap

**Secrets.** The user types every key into Vercel. For the three commands that must reach production from this computer, the user makes `.env.launch`, which git already ignores and Next never loads. Claude never prints it. The checks that write made-up rows (`check:jobs`, `check:credits`, `check:limits`, `check:sweep`, `check:delete`) never run with it.

**Invariants:** none change. `requireWorkspace()` stays the real check. `proxy.ts` gets two more public pages, `/privacy` and `/terms`.

**Failure modes**

| What happens | What to do |
|---|---|
| A bad deploy | Roll back to the last one in Vercel, which takes seconds |
| Costs or abuse rise | Set `FREE_IMAGES_PER_DAY=0` and redeploy, or make sign-up invite only again |
| `authorizedParties` is wrong | Nobody can sign in. Step 8 finds it while the door is closed |
| A migration is missing | Merging to `main` deploys, so migrations always run before the merge |

**Trade-off:** a separate Cloudinary account and database mean two sets of keys. Sharing them would be quicker, but one wrong command on test data could delete real people's ads.

## Cost

| What | Price | When |
|---|---|---|
| Domain | depends on the name, yearly | step 1 |
| Vercel Pro | $20 a month | step 9 |
| Cloudinary Plus | $99 a month, or $89 billed yearly | step 9 |
| Image credits at 20 images a day | at most about 4,200 a month. That is about $42 if a credit is about 1 cent, which the user confirms in Cloudinary's console | step 9 |

So a busy beta costs about $160 a month, and nothing monthly before step 9. Clerk is free at this size. The user confirms Prisma's plan and backups in step 6.

**Test budget:** 5 real images on the new Cloudinary account: one from `check:provider`, two from a prompt, one Edit and one 16:9. That is about 29 of its 50 free image credits. Ask before going over.

## Steps

Branch `feat/17-launch` from `main`. Commit each step once its check passes. **You** marks what only the user can do.

- [ ] 1. **You:** buy the domain. **Claude:** copy this plan to `prompts/17-launch.md`, index it and commit. (check: the domain is yours, and you can edit its DNS)
- [x] 2. **Selling switch.** `lib/sales.ts`, and every place listed in Design. (check: with it off, no page offers a way to buy, at 1440 and 390 px. With it on, everything is as today)
- [ ] 3. **Legal pages, footer and headers.** Draft both texts, checked against the code and `docs/data-model.md`. (check: both pages open signed out, at 1440 and 390 px) **You:** review the text, and give the name, contact address and country. They become public, on the site and in the repo.
- [x] 4. **`check:launch`, `authorizedParties` and `vercel.json`** (`sin1`, only `main` deploys, still the daily timer). (check: the script fails in the right places against `localhost`)
- [ ] 5. **Clerk production.** Creating it can't be undone, so Claude asks first. **You:** add the DNS records, and make Google's credentials and enter them in Clerk. **Claude,** with a dry run first: invite only, bot protection on, disposable addresses and subaddresses blocked, billing off, Apple off, consent to the two legal pages required. **You,** in the dashboard: turn off "Delete account" and creating organizations. (check: Clerk reports the domain as complete)
- [ ] 6. **Database and Cloudinary production.** **You:** approve the new database, make a new Cloudinary account, and fill in `.env.launch`. **Claude:** apply the migrations, run `setup:cloudinary`, then `check:uploads`, `check:render` and one paid `check:provider`. Each command first prints which host and account it uses. (check: `prisma migration status` is clean, and all three checks pass)
- [ ] 7. **First deploy.** Ask first. Merge whatever is left, with the migrations already run. **You:** create the Vercel project from GitHub, enter the keys for Production only, and add the domain. The `CRON_SECRET` is a new random one. Then turn on the daily check (plan 19): in GitHub, set the variable `SITE_URL` and the secret `CRON_SECRET`, first to a wrong value, run "Daily check" by hand and see the email arrive, then to the right one. Run `npm run sweep -- --list` against production before the first real sweep. (check: `check:launch` passes, except for being invite only, and "Daily check" is green with the right secret)
- [ ] 8. **Test the closed site** as an invited user, with the rest of the image budget (see Verification). **Stop and fix** if deleting the account fails.
- [ ] 9. **Pay, then open.** **You:** buy Vercel Pro and Cloudinary Plus, choose the image credit plan, set its spending limit if it has one, and publish the Google app. **Claude:** set the timer to every 10 minutes. After your clear yes, switch sign-up to public. (check: `check:launch` passes in full, and a new visitor signs up)
- [ ] 10. **Close out.** Watch the first timer run and the first day's errors in Vercel. Fill in Result, correct `CLAUDE.md` and the handoff, and propose the `AGENTS.md` lines. Ask before saving those.

## Files

- **Create:** `prompts/17-launch.md`, `lib/sales.ts`, `app/privacy/page.tsx`, `app/terms/page.tsx`, `components/site-footer.tsx`, `scripts/check-launch.ts`.
- **Change:** `lib/{limits,site}.ts`, `proxy.ts`, `next.config.ts`, `vercel.json`, `app/{page,sitemap}.ts(x)`, `app/pricing/page.tsx`, `app/profile/page.tsx`, `components/pricing/plan-action.tsx`, `components/landing/plan-strip.tsx`, `components/studio/{chat-sidebar,chat-not-found,preview-panel}.tsx`, `app/design-system/`, `.env.example`, `package.json`.
- **Change only if step 8 needs it:** `lib/account/delete.ts`.
- **Reuse:** `StudioLimits.canUpgrade`, the `Off` and `Note` parts of `plan-action.tsx`, `SITE_URL`, `setup-cloudinary.ts`, and the `check()` pattern of the other scripts.

## Acceptance criteria

- WHEN a visitor opens the domain, THE APP SHALL show the landing page, with links to the privacy policy and terms.
- WHEN sales are closed, THE APP SHALL show Pro and Team as "Coming soon" and offer no way to buy.
- WHEN a Free user runs out, THE APP SHALL say when it resets and not mention upgrading.
- WHEN someone signs up, THE APP SHALL require consent to the terms and privacy policy.
- WHEN all Free workspaces together reach the daily cap, THE APP SHALL refuse more images and charge nothing.
- WHEN a user deletes their account in production, THE APP SHALL delete their rows, images and Clerk account.
- WHEN anyone calls the sweep route without the secret, THE APP SHALL refuse.
- WHEN a branch other than `main` is pushed, Vercel SHALL NOT deploy it.

## Verification

- **Before merging:** `lint`, `typecheck`, `build`, and every free `check:` script on development, at most three at a time. Test the selling switch both ways in the browser at 1440 and 390 px.
- **On the closed site (step 8):**
  1. Sign up with an invitation, by email and with Google. The consent box and Clerk's form match the design.
  2. Upload a photo and send one prompt. Then Edit one ad, make its 16:9, add a headline and download it.
  3. The new `Asset` rows have a `providerAssetId`. This closes the check open since plan 14.
  4. Unsigned image URLs are refused.
  5. Call the sweep once with its secret and once without. `audit:credits` shows 0 mismatches.
  6. Time the first page after 10 quiet minutes, and compare Vercel's region with the database's.
  7. **Delete the account.** Its rows, images and Clerk user are gone.
- **Proof of the principle:** close sign-up again after opening, confirm a stranger is refused, and reopen. Roll one deploy back and forward.

## Risks and open questions

- **Payments may never work with Clerk Billing,** if the Stripe account is in one of the six countries. Selling would then need another provider and new entitlement code. **Find out the country during the beta,** before promising prices to anyone.
- **The legal texts are drafts, not legal advice.** The beta shouldn't open until the user is happy with them.
- **The image credit price is unconfirmed.** Cloudinary shows it only in its console. If a paid plan charges without a limit, `FREE_IMAGES_PER_DAY` is the only ceiling.
- **20 images a day is 10 prompts.** Early visitors can hit "try again tomorrow". Raise it once the real cost is known.
- **Up to 45 direct database connections,** 5 for each server. A sudden crowd could use them up, and the pooler isn't safe yet.
- **Nobody is told when the sweep fails.** During the beta, someone has to look at Vercel's logs.
- Not known until tried: what Clerk's `has()` and billing calls answer with billing off, and whether the consent box needs a paid Clerk plan.

## Result

**Paused on 2026-12-22, because the user will buy the domain later.** Steps 2 to 4 are built and merged in pull request #21, earlier than step 7 planned, so that new work builds on them. Nothing is deployed, because no Vercel project exists. Step 3 waits for the user's review and the three facts in `OPERATOR` (`lib/site.ts`).

Evidence:

- Selling closed, in the browser: no page offered a way to buy, for a visitor, a Free user and a Pro user. Selling open, in a production build: "Upgrade to Pro", "Create a team" and "See plans" are back.
- `salesOpen()` was tried with six pairs of key and setting. With a live key only `SALES_OPEN=true` opens it, not `yes` and not an empty value.
- `authorizedParties`: one signed-in user reached the studio on the normal address, and was sent to sign in on a server told that it lives on another domain.
- `check:launch` against `localhost`: 21 checks passed. 14 failed, each for something only production has.
- Only `main` deploys, tested with `minimatch`. A branch name with a part that starts with a dot would also deploy, so don't use one.
- Lint, types, build and all free checks pass. No real images were made.

Choices made while building:

- A Pro user keeps "Manage plan" while selling is closed, so nobody is stuck in a plan.
- An unpaid team is told to switch to Personal, because the Team plan can't be bought.
- Cloudinary's docs don't say which companies its AI models send photos and prompts to. The privacy policy therefore says other companies may process them.
- The texts promise three things that people must keep, not the code: an email before important changes, an email before the beta ends, and an age limit of 18.
- `/terms` says the other plans can't be bought yet. Plan 18 has to change that.

Not tested yet: everything in steps 5 to 9, and the pages for hidden chats and a used-up month with selling closed, which were checked only by type and logic.

## What we learned
