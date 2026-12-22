# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

`AGENTS.md` is the project's memory and the single source of truth for brand, commands, ownership boundaries, design invariants, cost safety, gotchas and the feature workflow. It is imported below; edit that file, not this one, when a lasting decision changes.

@AGENTS.md

## Current state (update as plans land)

- Starting a session: read the `Next session` block at the top of `docs/handoff-report.md`. It has the branch, the next step and open decisions. It is left unimported on purpose, so it costs nothing until read.
- Done: plan 01, the design system (tokens, `components/ui/`, `Logo`, `AppHeader`, and the dev-only `/design-system`), plan 02, the studio (`/studio`, `/studio/[chatId]`, `components/studio/`, `lib/data/` over sample data, `app/studio/actions.ts`), plan 03, Clerk auth (`/sign-in`, `/sign-up`, `proxy.ts`, `lib/clerk-appearance.ts`, `AccountButton`), plan 04, the database (`docs/data-model.md` as one `init` migration, `prisma/`, `npm run check:db`, `lib/data/studio.ts` on Postgres), plan 05, product photo uploads (`lib/cloudinary/`, `lib/upload.ts`, `npm run check:uploads`), plan 06, real ads (`lib/cloudinary/generate.ts`, `lib/data/generations.ts`, `lib/jobs/run.ts`, one to four per prompt), plan 07, Edit, Background and Remove (`lib/actions/`, `lib/cloudinary/effects.ts`, `components/studio/version-strip.tsx`, linked versions), plan 08, teams with Clerk organizations (`lib/workspace.ts`, `lib/senders.ts`, `components/account-button.tsx`, the `teams` migration), plan 09, headline, sizes and downloads (`lib/headline.ts`, `lib/cloudinary/render.ts`, `queueFill()`, `components/studio/extend-frame.tsx`, `headline-form.tsx`, `npm run check:render`), plan 10, the pricing page (`/pricing`, `lib/plans.ts`, `components/pricing/`, `getWorkspace()`), plan 11, billing (`lib/entitlements.ts`, `lib/limits.ts`, `lib/billing.ts`, `lib/clerk-plans.ts`, `components/studio/limit-notice.tsx`, `npm run check:billing` and `check:credits`; Clerk test payments only), plan 12, failure handling (`lib/jobs/visit.ts`, `lib/jobs/sweep.ts`, `app/api/cron/sweep`, `lib/data/audit.ts`, `lib/cloudinary/delete.ts`, `npm run check:sweep`, `sweep` and `audit:credits`), plan 13, the profile page and deletion (`/profile`, `lib/account/`, `lib/deletion.ts`, `lib/cloudinary/delete.ts`, `components/ui/dialog.tsx`, `npm run check:delete`), plan 14, abuse limits (`lib/rate-limits.ts`, `lib/data/rate-limits.ts`, `allowanceOf()`, `settleDue()`, the `abuse_limits` migration, `npm run check:limits`), and plan 15, the landing page (`app/page.tsx`, `components/landing/`, `public/landing/`, `lib/site.ts`, `app/robots.ts`, `app/sitemap.ts`).
- `requireWorkspace()` reads Clerk's `auth()`, redirects to `/sign-in`, and returns the open workspace (`orgId ?? userId`) and the user. The studio layout stays static, so it runs first in each async part inside its own `<Suspense>`, not in the layout itself. A new Clerk user starts with no chats; seed sample chats with `npx tsx prisma/seed.ts <clerkUserId>`.
- Clerk app: the "Muse" dev instance (`app_3NSWbzSbhOjslqGj0FDk5ptzCQo`), phone turned off. Keys live in `.env`. Test users use a `+clerk_test` email and code 424242; `admuse-tester+clerk_test@example.com` (Ada Tester, `user_3NWGZcRxynKql0mxOwwneenx2YF`) exists and is seeded. `admuse-teammate+clerk_test@example.com` (Sam Teammate) is a member of her team "Sole Studio", and `admuse-newcomer+clerk_test@example.com` (Nia Newcomer) has an invitation to it waiting. In the browser pane, sign in on `localhost:3000/sign-in` with that email and code, since the pane can't open Clerk's test-session link.
- Database: the Prisma Postgres project `admuse` (ap-southeast-1); `DATABASE_URL` is in `.env`. The `user_other` chat is the fixture for ownership checks. Prisma MCP actions that create things need approval in the Prisma console, and the request expires after about 6 minutes, so have the user open the approvals page first.
- `zod` 4.6.7 and `@clerk/nextjs` 7.15.0 are installed (pinned).
- There is no test runner. The `check:` scripts in AGENTS.md take its place.
- `/` is the landing page, and `proxy.ts` sends signed-in people from it to `/studio`. To see it while signed in on `localhost`, open `http://127.0.0.1:3000`, which has its own cookies.
- `prompt-assets/*.png` are the designs (studio, pricing, profile, sign-in, sign-up, design system) that UI plans build from.
- `@/*` maps to the repo root.
- The browser pane's `preview_start` with a name looks for `.claude/launch.json` in the parent folder, so run `npm run dev` from a background shell and open `http://localhost:3000` with `preview_start` and a `url`. A dev server may already be running on 3000 for this folder; `next dev` then refuses to start a second one, so use the running one.

## Claude Code mapping for AGENTS.md terms

- "Question panel" means the `AskUserQuestion` tool, "plan mode" means `EnterPlanMode`, and "subagent" means the `Agent` tool.
- Screenshots: the built-in browser tools (`mcp__Claude_Browser__*`) with `resize_window` at 1440 and 390 px.
