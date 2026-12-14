# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

`AGENTS.md` is the project's memory and the single source of truth for brand, commands, ownership boundaries, design invariants, cost safety, gotchas and the feature workflow. It is imported below; edit that file, not this one, when a lasting decision changes.

@AGENTS.md

## Current state (update as plans land)

- The repo is still the Create Next App scaffold (Next.js 16.5, React 19.3, Tailwind 4 via `@tailwindcss/turbopack`, `cacheComponents` on). None of the `lib/`, `prisma/`, `components/` or `docs/` paths in AGENTS.md exist yet; they are the agreed target layout.
- Only `dev`, `build`, `start` and `lint` scripts exist. `typecheck` and the `check:*`, `setup:*`, `sweep` and `audit:*` scripts in AGENTS.md are added by the plans that introduce them. There is no test runner.
- There is no `.nvmrc` yet, despite `nvm use` in AGENTS.md. Use Node 24.
- `.gitignore` ignores `.env*`, which also hides `.env.example`; add `!.env.example` when that file is created.
- `prompt-assets/*.png` are the designs (studio, pricing, profile, sign-in, sign-up, design system) that UI plans build from.
- `@/*` maps to the repo root.

## Claude Code mapping for AGENTS.md terms

- "Question panel" means the `AskUserQuestion` tool.
- "Playwright MCP" for screenshots: use the built-in browser tools (`mcp__Claude_Browser__*`) with `resize_window` at 1440 and 390 px if Playwright isn't connected.
