# 11 · Billing and limits

Status: done

**Request:** "Now connect real billing with Clerk billing using the Clerk plugin, where a person buys Pro at a team, and admin buys Team. The upgrade button opens Clerk checkout, and limits and features come from the plan of whatever is open (personal or a team), checked on the server every time. An unpaid team can invite people but not generate."

Read as: a person buys Pro for themselves, and in a team an admin buys Team.

## Context

Every ad costs real money, and nothing limits it yet. `/pricing` (plan 10) promises plans whose buttons say "Coming soon", `getUsage()` shows everyone Pro's 200, and no job is charged. The tables for charging (`UsagePeriod`, `CreditEntry`) have existed since plan 04 and are unused by the app.

## Goal

A person can buy Pro and a team's admin can buy Team in Clerk's checkout. From then on, the open workspace's plan decides how many ads it can make, how many per prompt, how large downloads are and how far back chats go. The server reads the plan on every request and charges every job in the same transaction that saves it.

| Open workspace | Generations / month | Per prompt | Longest side | Chats |
|---|---|---|---|---|
| Personal, Free | 10 | 2 | 720 px | 30 days |
| Personal, Pro | 200 | 4 | full | all |
| Team, unpaid | **0** | none | 720 px | 30 days |
| Team, paid | 600, shared | 4 | full | all |

## Out of scope

Going live (it needs the user's own Stripe), annual prices, trials, top-ups, webhooks, the sweeper, `audit:credits`, upscaling, and charging for work done before this plan. No schema change and no new dependency.

## Decisions

Answered by the user:
- Free previews and downloads stop at 720 px on the long side. Pro and Team get the full size, about 1K. The preview is capped too, or saving it would get around the limit.
- The Team button in Personal opens Clerk's Create team window, then returns to `/pricing` with the new team open.
- A team that stops paying keeps 30 days of chats, like Free. Older ones are hidden, never deleted.

Defaults:
- **The plan is read with a scope: `has({ plan: "user:pro" })` or `has({ plan: "org:team" })`.** In the installed `@clerk/shared`, an unscoped check matches a user's plan and a team's plan alike, so it could let a personal Pro plan unlock an unpaid team.
- **We ask Clerk only for the plan, and `lib/plans.ts` says what it includes.** Checking Clerk's features as well would be a second source of truth. The three features are still attached to the plans, so Clerk's own windows list them.
- **No webhook and no copy of the plan.** The plan comes from the signed session token. The token lives 60 s, so a change can take that long to arrive. After checkout we refresh it at once.
- **No Clerk seat limit on the Team plan.** The instance limit is already 5 members and covers paid and unpaid teams. Inviting needs no plan.
- **Everything that costs a generation is blocked in an unpaid team:** Generate, Edit, Background, Remove, 16:9 and Try again. Headlines, crops and downloads still work.
- **All or nothing, as `docs/data-model.md` says.** If a prompt needs 4 and 3 are left, nothing is charged, and the studio offers "Make 3 instead".
- **Months stay UTC calendar months.** Someone who used 10 on Free and buys Pro has 190 left.
- **Plan ids are looked up by slug**, because they differ between Clerk's dev and production instances. The lookup is cached for an hour. If it fails, or Clerk's price differs from `lib/plans.ts`, that buy button is disabled and the page still shows.

## Design

- **Principle:** ask who you are and what you paid for in one read, then spend with one conditional write.
- **Data:** no migration. This plan starts writing `UsagePeriod` and `CreditEntry`.
- **Invariants touched:** 1 (the plan and workspace come from the same session read), 2 (charge and refund run inside the job's transaction), 3 (a repeat hits the unique key before the charge), 4 (a refund happens only if our compare and set won), 5 (no Clerk or Cloudinary call inside a transaction), 9.

### Entitlements

`lib/entitlements.ts`, the only code that asks Clerk for a plan:

```ts
export type Entitlements = {
  plan: PlanKey | "unpaid-team";
  generations: number; variations: number; hdDownload: boolean; historyDays: number | null;
};
export function entitlementsOf({ orgId, has }): Entitlements
// orgId ? (has({ plan: "org:team" }) ? team : unpaid team) : (has({ plan: "user:pro" }) ? pro : free)
```

`getWorkspace()` and `requireWorkspace()` return `Session = Workspace & { entitlements, isAdmin }`, built from one `auth()` call. No caller can pair one workspace with another's plan. `isAdmin` uses `orgRole === "org:admin"`, because Clerk leaves system permissions out of the token. It only shapes the UI, and Clerk enforces who may buy.

Functions in `lib/data/` take the limits they need as arguments, so scripts can test them without Clerk.

### Charging

1. The action runs `requireWorkspace()`, then zod, and takes the limit and image count from the entitlements. A count from the browser can only lower the number.
2. [transaction] Save the messages and jobs as today. A repeated submit stops here on the unique key, uncharged.
3. Still in it, `chargeJobs(tx, …)` upserts the month's `UsagePeriod`, then runs `UPDATE … SET used = used + cost WHERE used + cost <= limit`. 0 rows throws `OverLimit`, which rolls everything back. Otherwise it adds one `charge` entry per job.
4. Commit, then `after()` runs the jobs as today.
5. [transaction] `failJob()` does its compare and set. If it won **and the job has a charge**, it adds a `refund` entry with the reason (200 characters at most) and lowers `used` in the job's own month. Jobs from before billing have no charge, so they get no refund.

`retryJob()` and `queueFill()` charge through the same function. The month comes from the job row, which the database's clock stamped.

### Failure modes

- **Server dies before the commit:** nothing was saved or charged.
- **Server dies after it:** the open chat's status route fails the job after its deadline, and that refunds it. If nobody opens the chat, the charge stays until the sweeper exists.
- **Two people spend a team's last generation:** the row lock lets one through. The other is refused.
- **Payment fails or the plan ends:** whatever Clerk puts in the token decides. Going over a lower limit only blocks new work.
- **Clerk is slow after checkout:** the page says the plan can take up to a minute.

### Pricing buttons

Server-rendered from the session. The client parts live in `components/pricing/plan-action.tsx`, using `CheckoutButton` and `SubscriptionDetailsButton` from `@clerk/nextjs/experimental`.

| Visitor | Free card | Pro card | Team card |
|---|---|---|---|
| Signed out | Get started | Get Pro → sign up | Get Team → sign up |
| Personal, Free | Your plan | **Upgrade to Pro** → checkout | Create a team |
| Personal, Pro | Included | Manage plan | Create a team |
| Team, unpaid, admin | Personal only | Switch to Personal | **Upgrade to Team** → checkout |
| Team, unpaid, member | Personal only | Switch to Personal | Ask an admin to upgrade (disabled) |
| Team, paid | Personal only | Switch to Personal | Manage plan (admin) or Your plan |

Under "Create a team": "Already have one? Open it from the account menu." When checkout completes, the page calls `getToken({ skipCache: true })`, then `router.refresh()`.

### Studio

- The credits pill shows the real number left.
- Unpaid team: the composer is replaced by one panel. Admins read "This team needs the Team plan to make ads." with an Upgrade button to `/pricing`. Members read "Ask an admin to upgrade." Existing ads can still be viewed, given headlines and downloaded.
- Out of generations: "You've used all 10 generations this month. They reset on 1 January." with a link to plans. Pro and Team show no upgrade link.
- `ActionState` gains `limit?: { left: number }`, which draws "Make 3 instead" or the link.
- The chat list ends with "4 older chats are hidden. Upgrade to see them." when there are any. Opening one by its link says the same, checked in `getChat()`.

## Clerk configuration

Dev instance only, through the Clerk plugin, with a dry run first. Billing and both free plans are already on.

- `pro`: user plan, 1900 cents. `team`: org plan, 4900 cents. Both monthly, USD, public, no trial, no annual price.
- Features on both: `four_variations`, `hd_download`, `full_history`.

## Cost

Generate uses 1 per image, so 4 on Pro and Team. Everything else is unchanged. Tests spend at most **2 Background or Remove runs** (about 0.1 Cloudinary plan credits). Only 4 image credits are left this month and a 4-ad prompt needs about 28, so **four real ads from one prompt will not be tested**. Purchases use Clerk's test gateway and Stripe's published test card, so no money moves.

## Steps

Branch `feat/11-billing`, cut from `feat/10-pricing`, which is not merged yet.

- [x] 1. Add the plans to Clerk and write `npm run check:billing`, which compares slugs, payer types and prices with `lib/plans.ts`. (check: it passes, and fails when a price is changed)
- [x] 2. `lib/entitlements.ts` and the new `Session`. (check: all four workspaces resolve correctly, and personal Pro inside an unpaid team gets 0)
- [x] 3. Charge and refund in `lib/data/generations.ts` and `studio.ts`, with `npm run check:credits`. (check: races, repeats, refunds, and the ledger sum equals `used`)
- [x] 4. Wire the server actions, the image count, two more compositions in `lib/ad-prompt.ts`, and replies that name the real count. (check: `check:jobs` passes)
- [x] 5. Pricing buttons and checkout. (check: Ada buys Pro, then Team, and the pill changes without signing in again)
- [x] 6. Studio states: unpaid, out of generations, fewer left. (check: screenshots)
- [x] 7. 720 px cap in `renderAd()` and `imageOf()`, and the 30 day history. (check: `check:render`, and a Free page holds no larger URL)
- [x] 8. `/design-system`, full verification, close out.

## Files

- **Create:** `lib/entitlements.ts`, `lib/billing.ts` (plan ids by slug, with a timeout), `components/pricing/plan-action.tsx`, `components/studio/limit-notice.tsx`, `scripts/check-billing.ts`, `scripts/check-credits.ts`.
- **Change:** `lib/auth.ts`, `lib/workspace.ts`, `lib/action-state.ts`, `lib/ad-prompt.ts`, `lib/actions/index.ts`, `lib/data/{generations,studio,types}.ts`, `lib/cloudinary/render.ts`, `app/studio/**`, `app/pricing/page.tsx`, `components/studio/{new-chat-form,chat-workspace,chat-sidebar,chats-drawer}.tsx`, `scripts/{check-jobs,check-render}.ts`, `package.json`, `docs/data-model.md`.
- **Reuse:** `isUniqueViolation()`, `wasSubmitted()`, `insertJob()`, `frameOf()`, `PlanCard`, `Button`, and the `refresh()` already in each action.

## Acceptance criteria

- WHEN a person on Free presses Upgrade to Pro THE APP SHALL open Clerk's checkout and, once paid, show 200 minus what they used.
- WHEN an admin buys Team THE APP SHALL give that team 600 and 4 per prompt, and change nothing in anyone's Personal workspace.
- WHEN someone with personal Pro opens an unpaid team THE APP SHALL refuse every paid action, also when the action is called directly.
- WHEN an unpaid team's admin invites someone THE APP SHALL let them.
- WHEN two requests race for the last generation THE APP SHALL accept exactly one.
- WHEN a job fails THE APP SHALL give its generation back once.

## Verification

- `npm run lint`, `typecheck`, `build`, `check:billing`, `check:credits`, `check:jobs`, `check:db`, `check:render`, `check:uploads`.
- **Proof of the principle (`check:credits`):** 20 sends at once against a limit of 10 charge exactly 10. A double submit charges once. Failing a job twice at once refunds once. A refund after the month changes goes to the old month. For every workspace, `sum(delta) = used`.
- **Browser, 1440 and 390 px:** Ada buys Pro, opens her unpaid team "Sole Studio", is refused, invites someone, buys Team, and runs one real Background. Sam (member) sees no buy button and is refused by Clerk if he tries. Cancel, and check that access lasts to the end of the period.
- The direct call: send the server action from an unpaid team's session, and confirm no new row.

## Risks and open questions

- **Going live may be blocked.** Clerk's docs list Brazil, India, Malaysia, Mexico, Singapore and Thailand as unsupported. They also say cards that need 3D Secure fail, and that Clerk Billing handles no tax or VAT. Check where your Stripe account would be before planning a launch.
- Clerk's docs don't say what the token holds while a payment is past due. Test it if the gateway allows, or record it as untested.
- `CheckoutButton` is marked experimental. Versions are already pinned.
- Until the sweeper exists, a crashed job in a chat nobody reopens keeps its charge.
- Signed image URLs never expire, so full-size links saved while on Pro keep working after a downgrade.
- One person can still make many teams, but each starts at 0, which closes the loophole from plan 08.

## Result

Shipped as planned. Clerk sells Pro to a person and Team to a team's admin, from the buttons on `/pricing`. `requireWorkspace()` returns the open workspace together with what its plan allows, and every job is charged in the transaction that saves it and refunded in the one that fails it.

Differences from the plan:
- The plan id lookup is split in two: `lib/clerk-plans.ts` compares Clerk with `lib/plans.ts`, and `lib/billing.ts` caches it for the page. `npm run check:billing` needs the first without the second.
- At 0 generations the whole prompt form is replaced, and uploads are refused too, because a photo is only good for making ads.
- The 30 day rule is checked when chats are read, not when a prompt is sent.
- The credits pill says "1 credit" when one is left.

Checked:
- `lint`, `typecheck`, `build`, `check:billing`, `check:credits` (36), `check:db` (28), `check:uploads` (23), `check:render` (with three new 720 px checks) and `check:jobs` (64). `check:jobs` failed once on an empty Cloudinary error while the build ran beside it, and passed alone. The job involved stayed unfinished for the next look, as designed. 108 racing failures on the refund path gave no error and refunded every job once.
- Browser, with Clerk's test card: the test admin bought Pro (pill to 197) and then Team (600), without signing in again. Personal did not change.
- With personal Pro and an unpaid team open, nine direct calls (Generate, Generate with a count of 4, Edit, Background, Remove and four fills) were refused and added no row.
- The unpaid team could still invite. A member saw no buy button, and Clerk refused their checkout with a 403.
- One real Background in the paid team: charged once, 599 left.
- Cancelling keeps Team until the end of the paid period. Once ended, the team was back at 0, its ads stopped at 720 px, and its chats stayed.
- Free: "Make 1 instead", the empty month, 4 hidden chats, and a hidden chat opened by its link. The studio and pricing were also checked at 390 px.

Not tested: four real ads from one prompt (too few Cloudinary credits), a renewal, a declined or past due payment, Clerk's checkout window at 390 px, and production billing.

Spent: one Background, about 0.23 Cloudinary plan credits. The plan's "about 0.1" for two runs was too low. The payments were test payments.

One prompt that would have produced this in one pass: "Sell pro (user) and team (org) with Clerk Billing. Read the plan with has({ plan: 'user:pro' }) or has({ plan: 'org:team' }) in the same call that finds the workspace, take every number from lib/plans.ts, charge in the transaction that saves the job and refund in the one that fails it, and give an unpaid team 0."

## What we learned

Keep "who is asking" and "what they paid for" in one read. If they come from two calls, some caller will one day pair a team with a person's plan.

Never read first and write later when spending. `UPDATE … WHERE used + cost <= limit` lets the database settle races, so there is nothing to lock or check in our code.

A refusal is only proof when it is refused for the right reason. The first direct calls failed on a badly built form, which looked like success until the message was read. A FormData argument needs its keys sent as `_1_name`.

Clerk saves a switch of workspace only from a focused window. A script in an unfocused browser pane sees the switch happen and then come back.
