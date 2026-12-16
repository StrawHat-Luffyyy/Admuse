# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

`AGENTS.md` is the project's memory and the single source of truth for brand, commands, ownership boundaries, design invariants, cost safety, gotchas and the feature workflow. It is imported below; edit that file, not this one, when a lasting decision changes.

@AGENTS.md

## Current state (update as plans land)

- Done: plan 01, the design system (tokens, `components/ui/`, `Logo`, `AppHeader`, and the dev-only `/design-system`), plan 02, the studio (`/studio`, `/studio/[chatId]`, `components/studio/`, `lib/data/` over sample data, `app/studio/actions.ts`), and plan 03, Clerk auth (`/sign-in`, `/sign-up`, `proxy.ts`, `lib/clerk-appearance.ts`, `AccountButton`). The data model is agreed in `docs/data-model.md` (design session, 2026-12-16), and the database plan builds from it. There is no `prisma/` yet. That path in AGENTS.md is the agreed target layout.
- `requireUserId()` reads Clerk's `auth()` and redirects to `/sign-in`. The studio layout stays static, so it runs first in each async part inside its own `<Suspense>`, not in the layout itself. The sample store gives each new Clerk user id its own copy of the seed.
- Clerk app: the "Muse" dev instance (`app_3NSWbzSbhOjslqGj0FDk5ptzCQo`), phone turned off. Keys live in `.env`. Test users use a `+clerk_test` email and code 424242; `admuse-tester+clerk_test@example.com` (Ada Tester) exists.
- `zod` 4.6.7 and `@clerk/nextjs` 7.15.0 are installed (pinned).
- Scripts: `dev`, `build`, `start`, `lint` and `typecheck`. The `check:*`, `setup:*`, `sweep` and `audit:*` scripts come with the plans that introduce them. There is no test runner.
- There is no `.nvmrc` yet, despite `nvm use` in AGENTS.md. Use Node 24.
- `app/page.tsx` is still the Create Next App scaffold and has no colors now that the default scales are off. A later plan replaces it.
- `prompt-assets/*.png` are the designs (studio, pricing, profile, sign-in, sign-up, design system) that UI plans build from.
- `@/*` maps to the repo root.
- The browser pane's `preview_start` with a name looks for `.claude/launch.json` in the parent folder, so run `npm run dev` from a background shell and open `http://localhost:3000` with `preview_start` and a `url`. A dev server may already be running on 3000 for this folder; `next dev` then refuses to start a second one, so use the running one.

## Claude Code mapping for AGENTS.md terms

- "Question panel" means the `AskUserQuestion` tool.
- Screenshots: the built-in browser tools (`mcp__Claude_Browser__*`) with `resize_window` at 1440 and 390 px.
