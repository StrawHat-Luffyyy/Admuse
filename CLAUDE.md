# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

`AGENTS.md` is the project's memory and the single source of truth for brand, commands, ownership boundaries, design invariants, cost safety, gotchas and the feature workflow. It is imported below; edit that file, not this one, when a lasting decision changes.

@AGENTS.md

## Current state (update as plans land)

- Done: plan 01, the design system (tokens, `components/ui/`, `Logo`, `AppHeader`, and the dev-only `/design-system`), and plan 02, the studio (`/studio`, `/studio/[chatId]`, `components/studio/`, `lib/data/` over sample data, `app/studio/actions.ts`). There is no real auth, `prisma/` or `docs/` yet. Those paths in AGENTS.md are the agreed target layout.
- `lib/auth.ts` is a stub: `requireUserId()` calls `connection()` and returns `"user_sample"`. The Clerk plan replaces its body. The studio layout stays static, so `requireUserId()` runs first in each async part inside its own `<Suspense>`, not in the layout itself.
- `zod` 4.6.7 is installed (pinned) for action input.
- Scripts: `dev`, `build`, `start`, `lint` and `typecheck`. The `check:*`, `setup:*`, `sweep` and `audit:*` scripts come with the plans that introduce them. There is no test runner.
- There is no `.nvmrc` yet, despite `nvm use` in AGENTS.md. Use Node 24.
- `.gitignore` ignores `.env*`, which also hides `.env.example`; add `!.env.example` when that file is created.
- `app/page.tsx` is still the Create Next App scaffold and has no colors now that the default scales are off. A later plan replaces it.
- `prompt-assets/*.png` are the designs (studio, pricing, profile, sign-in, sign-up, design system) that UI plans build from.
- `@/*` maps to the repo root.
- The browser pane's `preview_start` with a name looks for `.claude/launch.json` in the parent folder, so run `npm run dev` from a background shell and open `http://localhost:3000` with `preview_start` and a `url`. A dev server may already be running on 3000 for this folder; `next dev` then refuses to start a second one, so use the running one.

## Claude Code mapping for AGENTS.md terms

- "Question panel" means the `AskUserQuestion` tool.
- Screenshots: the built-in browser tools (`mcp__Claude_Browser__*`) with `resize_window` at 1440 and 390 px.
