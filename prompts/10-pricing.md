# 10 · Pricing page

Status: done

**Request:** "Build the pricing page from the attached design using our design system components. Show: the free plan with 10 generations a month and 2 variations; Pro at $19 a month with 200 generations, 4 variations, HD downloads, and a full chat history; Team at $49 a month for up to 5 people sharing 600 generations with everything in Pro. Keep the plan details in one place so billing can use them later. Make it work on phones, and don't connect payments yet."

## Context

`/pricing` is already in the header and open to visitors in `proxy.ts`, but it has no page, so it is a 404 today. The design (`prompt-assets/admuse-pricing.png`) shows two plans and older numbers. The request adds Team and sets the real numbers. `lib/plans.ts` is named in AGENTS.md but doesn't exist, and the only limit in code is a hard-coded 200 in `lib/data/studio.ts`.

**Goal:** anyone, signed in or not, can compare Free, Pro and Team and start on Free. The numbers live in one file that billing will read.

## Out of scope

Payments, Clerk Billing plans, `lib/entitlements.ts`, charging, enforcing any limit, HD download, 4 variations in the studio, and the limit of 5 people. No schema change, no new dependency.

## Decisions

Yours:
- **Pro and Team buttons** are disabled and say "Coming soon".
- **Layout:** heading on top with the photo at its right, then three wide cards. This departs from the design's left column.
- **Photo:** the existing `public/sample/perfume-ad.webp`, in a rounded tile inside corner brackets. It is a placeholder for the design's cut-out.

Defaults I picked:
- **Your numbers win over the design:** Pro is 200 generations, not 1,000.
- **Dropped from the design:** "Basic / Advanced AI editing" and "Priority generation", because every plan gets the same editing and no priority queue exists.
- **Free also lists** "1:1, 4:5 and 16:9 sizes" (built) and "30 days of chat history" (agreed in `docs/data-model.md`, not enforced yet).
- **Pro lists only what it adds**, under "Everything in Free, plus". Team says "Everything in Pro, plus".
- **Get started** links to `/sign-up` for everyone. `proxy.ts` already sends signed-in users on to `/studio`, so the cards need no session.
- **Signed-in visitors** see their credits and account menu in the header. Signed-out visitors see the header without them.
- **Button text** uses our `Button` style (caps, Space Grotesk), not the design's sentence case.

## Design

**Principle:** one source of truth. The cards are generated from the same data billing will enforce, so the page can't promise different numbers.

**`lib/plans.ts`** holds plain data with no imports from Clerk or React:

```ts
export type PlanKey = "free" | "pro" | "team";

export type Plan = {
  key: PlanKey;
  name: string;
  /** US dollars a month. */
  price: number;
  /** Images made by AI per UTC calendar month, shared by everyone in the workspace. */
  generations: number;
  /** Ads made for each prompt. */
  variations: number;
  hdDownload: boolean;
  /** How far back the chat list goes. null means every chat. */
  historyDays: number | null;
  people: number;
};

export const PLANS = {
  free: { key: "free", name: "Free", price: 0,  generations: 10,  variations: 2, hdDownload: false, historyDays: 30,   people: 1 },
  pro:  { key: "pro",  name: "Pro",  price: 19, generations: 200, variations: 4, hdDownload: true,  historyDays: null, people: 1 },
  team: { key: "team", name: "Team", price: 49, generations: 600, variations: 4, hdDownload: true,  historyDays: null, people: 5 },
} as const satisfies Record<PlanKey, Plan>;
```

Marketing copy stays with the page, and every number in it is read from `PLANS`. `getUsage()` uses `PLANS.pro.generations` instead of `200`, with the same behavior as today.

**Page flow**
1. The heading, cards and footer are static and prerendered. They read no user data.
2. `PricingHeader` is async, inside `<Suspense>`. Its fallback is the signed-out `AppHeader active="pricing"`.
3. It calls the new `getWorkspace()` in `lib/auth.ts`, which returns `null` when signed out. `requireWorkspace()` is rewritten on top of it and behaves the same. [network call: Clerk session]
4. If there is a workspace, it reads `getUsage(workspaceId)` and passes credits and `<AccountButton />`. [database read]

**Invariants:** only 1 (ownership). The one read is scoped to the session's workspace. The page doesn't call `requireWorkspace()` because it is public, which is an exception to the rule in AGENTS.md. No credits move.

**Failure:** if the usage read fails, log it and show the header without the credits pill, so a database problem never takes down a public page.

## Layout

| Part | Built with |
|---|---|
| Page frame | Same padding as the studio, `AppHeader` on top, `CornerFrame` around the content, `max-w-7xl` |
| Heading block | `Pill tone="subtle"` "Pricing" with an arrow; `h1` "Choose your plan", `font-display text-title uppercase` (`text-h1` on phones); "Generate, edit and create high-impact product ads with AI." |
| Photo | `CornerFrame` with `ImageTile`, right of the heading, about 320 px wide and cropped to the bottle, with a `glow-streak` beside it |
| Cards | `Panel` with `rounded-xl border-ink`: plan `Pill`, price in `text-title` with "/ month", one line of text, `Divider`, checklist with lucide `Check`, button pinned to the bottom so all three line up |
| Pro card | `Pill tone="mint"`, teal `glow-streak` in the top right corner, yellow `action` button |
| Free and Team | `Pill` `subtle` and `outline`, `secondary` buttons, so yellow stays on one action |
| Footer | `Barcode` left, "AdMuse / Pricing" and three small squares right, in muted text |

Card copy:

| | Free | Pro | Team |
|---|---|---|---|
| Line | Try AdMuse on your own product. | For creators and businesses who post often. | For teams making ads together. |
| List | **10** generations / month; **2** variations per prompt; 1:1, 4:5 and 16:9 sizes; 30 days of chat history | Everything in Free, plus: **200** generations / month; **4** variations per prompt; HD downloads; Full chat history | Everything in Pro, plus: **600** generations / month, shared; Up to **5** people |
| Button | Get started | Coming soon (disabled) | Coming soon (disabled) |

**Phones and tablets:** three columns from `lg` (1024 px). Below that, one column in the order Free, Pro, Team. The photo is hidden below `md` so the plans come up quickly. Buttons are full width and at least 44 px tall. No new tokens are needed.

## Cost

Zero generations, in use and in tests.

## Steps

- [x] 1. `git fetch`, then branch `feat/10-pricing` from `origin/main` (the current branch is already merged as #12, and local `main` is 8 commits behind). Save this plan as `prompts/10-pricing.md` and index it. (check: clean tree)
- [x] 2. Add `lib/plans.ts` and use it in `getUsage()`. (check: typecheck; the studio pill shows the same number as before)
- [x] 3. Add `getWorkspace()` and rebuild `requireWorkspace()` on it. (check: signed-out `/studio` still goes to `/sign-in`)
- [x] 4. Build the page and `PlanCard`. (check: lint and typecheck; the page opens signed out)
- [x] 5. Compare screenshots with the design at 1440 and 390 px, and fix differences. (check: no sideways scroll, cards line up)
- [x] 6. Verify, close out, and propose the doc edits below. (check: every item in Verification)

Commit after each step passes.

## Files

- **Create:** `lib/plans.ts`, `app/pricing/page.tsx`, `components/pricing/plan-card.tsx`, `prompts/10-pricing.md`
- **Change:** `lib/auth.ts`, `lib/data/studio.ts` (one line and its import), `prompts/README.md`
- **At close-out, with your OK:** `AGENTS.md` (plans are now `free`, `pro` and `team`; limits include Team's 600 for up to 5 people; the public page exception), `CLAUDE.md`, and the `Next session` block and "Not finished" table in `docs/handoff-report.md`

## Acceptance criteria

- WHEN a signed-out visitor opens `/pricing` THE APP SHALL show all three plans, with no credits or account menu.
- WHEN a signed-in user opens it THE APP SHALL also show the open workspace's credits and account menu.
- WHEN a signed-out visitor clicks Get started THE APP SHALL open `/sign-up`; a signed-in user SHALL land in `/studio`.
- THE Pro and Team buttons SHALL be disabled, and nothing on the page SHALL start a payment.
- WHEN a number changes in `lib/plans.ts` THE page SHALL show it with no other edit.

## Verification

- `npm run lint`, `npm run typecheck` and `npm run build` pass, and the build lists `/pricing` as partially prerendered.
- Browser pane, signed out and then as Ada Tester, at 1440, 1024 and 390 px, with no console errors.
- Proof of the principle: temporarily change Pro's `generations`, see both the card and the studio's credit limit change, then put it back.
- Keyboard: Tab reaches Get started with a visible focus ring. Each card has a heading and a real list.
- Temporarily make the usage read throw: the page still renders without the pill. Then undo it.

## Risks and open questions

- **The page describes limits the app doesn't enforce yet.** Everyone has a fixed 200 and gets 2 variations. Keep sign-ups closed until billing, as now.
- **For billing to decide:** whether a team without the Team plan gets any allowance, and how the 5-person limit is enforced. Teams can already be created today.
- A signed-in user may see the header shift slightly when credits load.

## Result

Shipped as planned: `/pricing` shows Free, Pro and Team from `lib/plans.ts`, works signed in and signed out, and starts no payment. `getUsage()` reads its limit from the same file, and `getWorkspace()` is the optional version of `requireWorkspace()` for public pages.

Differences from the plan:
- Pro's line is "For creators and small businesses.", because the longer one wrapped and pushed its divider below the others.
- The Pro streak uses a stronger blur than the hero's, to match the design's soft corner.

Checked: lint, typecheck and build; 1440, 1024 and 390 px signed in, and 1440 px signed out on a production build; keyboard focus; Get started in both states; a changed number reaching the card and the credits pill; a failed usage read. No generations spent.

Not tested: 390 px signed out.

One prompt that would have produced this in one pass: "Build /pricing from the design with the heading on top and three cards below (Free, Pro $19, Team $49), read every number from lib/plans.ts, disable the paid buttons as Coming soon, and show credits only when signed in."

## What we learned

A price page is a promise, so it should be drawn from the same data the system enforces. Keeping the plans as plain data, with no Clerk or React in the file, lets the page use it today and billing use it later. Streaming only the header keeps a public page fast, and keeps it up when the database is down.

When testing a production build, don't start it with `-H 127.0.0.1`: the proxy calls `localhost` internally and every page returns 500.
