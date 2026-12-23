# AdMuse

[![CI](https://github.com/StrawHat-Luffyyy/Admuse/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/StrawHat-Luffyyy/Admuse/actions/workflows/ci.yml)

**One photo. Many ads.** Upload a product photo, say what you want, and AdMuse makes the ad. Then change it by chatting.

![A plain product photo of black headphones, next to the ad AdMuse made from it: the same headphones on dark marble with a city at night behind them](app/opengraph-image.jpg)

AdMuse is a full-stack web app built with Next.js, PostgreSQL, Clerk and Cloudinary. It covers the whole path from a product photo to a finished ad, including teams, subscriptions and usage limits.

> **Status:** in development, not launched yet. The features below work, and payments run in Clerk's test mode.

## Contents

- [What it does](#what-it-does)
- [Plans](#plans)
- [Tech stack](#tech-stack)
- [Getting started](#getting-started)
- [Environment variables](#environment-variables)
- [Commands](#commands)
- [How it works](#how-it-works)
- [Project structure](#project-structure)
- [Deployment](#deployment)
- [Contributing](#contributing)
- [Documentation](#documentation)
- [License](#license)

## What it does

All four pictures below were made by AdMuse from the photo above. Each column shows the action and the prompt behind it.

| Generate | Edit | Remove | Background |
|---|---|---|---|
| ![Headphones on a dark table at night](public/landing/scene-night.webp) | ![The same scene in warm lamp light](public/landing/scene-lamp.webp) | ![The same scene without the mug](public/landing/scene-no-mug.webp) | ![The headphones on white marble](public/landing/scene-marble.webp) |
| "Late night city apartment, moody blue light, premium feel" | "Turn on the desk lamp so it gives a warm golden glow from the left" | "The mug" | "A bright sunlit white marble table, soft shadows" |

- **Generate.** Get 2 or 4 variations for each prompt, depending on the plan. Six ready-made ideas help with the first one.
- **Refine.** Edit an ad, replace its background or remove an object. Every change is a new version, so you can always go back.
- **Finish.** Add a headline, choose 1:1, 4:5, 16:9 or 9:16, and download. Paid plans can also upscale, up to 4096 × 4096.
- **Work together.** Create a team, invite people, and share chats and a monthly allowance.
- **Stay in control.** Chats are saved, and you can delete a chat or your whole account, images included.

Product photos can be JPG, PNG or WebP, up to 10 MB.

## Plans

| | Free | Pro | Team |
|---|---|---|---|
| Price per month | $0 | $19 | $49 |
| Generations per month | 10 | 200 | 600, shared |
| Variations per prompt | 2 | 4 | 4 |
| Full-size downloads | No | Yes | Yes |
| Upscaling | No | Yes | Yes |
| Chat history | 30 days | Unlimited | Unlimited |
| People | 1 | 1 | Up to 5 |

One **generation** is one image made by AI:

| Action | Cost |
|---|---|
| Generate | 1 per variation |
| Edit, Background or Remove | 1 |
| Extend to 16:9 or 9:16 | 1 each, once per ad |
| Upscale | 1, once per picture |
| Headline, 1:1, 4:5 and downloads | Free |

A generation that fails is refunded automatically. Prices and limits are defined in [`lib/plans.ts`](lib/plans.ts).

## Tech stack

| Area | Technology |
|---|---|
| Framework | [Next.js 16](https://nextjs.org) (App Router, Cache Components), [React 19](https://react.dev), TypeScript |
| Styling | [Tailwind CSS 4](https://tailwindcss.com), class-variance-authority, Lucide icons |
| Database | PostgreSQL with [Prisma ORM 8](https://www.prisma.io) (release candidate) |
| Sign-in, teams and billing | [Clerk](https://clerk.com) |
| AI images, storage and delivery | [Cloudinary](https://cloudinary.com) |
| Validation | [Zod](https://zod.dev) |
| CI | GitHub Actions |

## Getting started

### 1. Check what you need

- **Node.js 24** (24.11 or newer), the version CI uses.
- **A PostgreSQL 18 database.** The project is developed on [Prisma Postgres](https://www.prisma.io/postgres).
- **A Clerk application.** A development instance is enough.
- **A Cloudinary account** with the Image Generation add-on active. Making images uses your Cloudinary credits.

### 2. Install

```bash
git clone https://github.com/StrawHat-Luffyyy/Admuse.git
cd Admuse
npm install
```

### 3. Add your keys

```bash
cp .env.example .env
```

Fill in the [required variables](#environment-variables). Never commit `.env`.

### 4. Prepare the services

Create the tables, then the Cloudinary upload preset that generated ads use:

```bash
npx prisma db migrate
npm run setup:cloudinary
```

For teams, turn on Organizations in Clerk. For checkout, turn on Clerk Billing and create two plans:

| Plan | Slug | For | Price |
|---|---|---|---|
| Pro | `pro` | Users | $19 a month |
| Team | `team` | Organizations | $49 a month |

`npm run check:billing` confirms that they match the code.

### 5. Start the app

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) and create an account. Use `localhost` rather than `127.0.0.1`, where the sign-in forms don't load in development.

To fill the studio with sample chats, pass your user id from the Clerk dashboard:

```bash
npx tsx prisma/seed.ts <clerkUserId>
```

Sample chats are for looking around. To make ads, start a new chat with your own photo.

## Environment variables

[`.env.example`](.env.example) lists every variable with notes. Only those starting with `NEXT_PUBLIC_` reach the browser.

| Variable | Required | Purpose |
|---|---|---|
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | Yes | Clerk's public key |
| `CLERK_SECRET_KEY` | Yes | Clerk's server key |
| `NEXT_PUBLIC_CLERK_SIGN_IN_URL`, `NEXT_PUBLIC_CLERK_SIGN_UP_URL` | Yes | Sign-in and sign-up pages (keep the example values) |
| `NEXT_PUBLIC_CLERK_SIGN_IN_FALLBACK_REDIRECT_URL`, `NEXT_PUBLIC_CLERK_SIGN_UP_FALLBACK_REDIRECT_URL` | Yes | Where people land afterwards (keep the example values) |
| `DATABASE_URL` | Yes | Direct `postgres://` connection string |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Yes | Cloudinary access, server only |
| `CRON_SECRET` | In production | Protects the daily cleanup route (16 characters or more) |
| `SALES_OPEN` | No | `true` puts paid plans on sale in production |
| `FREE_IMAGES_PER_DAY` | No | Daily cap for all Free workspaces together (default 50) |
| `IMAGE_MODEL` | No | Switches to another model in [`image-models.ts`](lib/cloudinary/image-models.ts) |
| `DATABASE_URL_POOLED` | No | Pooled connection. Read the note in `.env.example` first |

## Commands

### Everyday

| Command | What it does |
|---|---|
| `npm run dev` | Starts the development server |
| `npm run build` | Builds for production |
| `npm run start` | Serves the production build |
| `npm run lint` | Runs ESLint |
| `npm run typecheck` | Checks the types |

### Database

| Command | What it does |
|---|---|
| `npx prisma contract emit` | Regenerates the types after a change to `prisma/contract.prisma` |
| `npx prisma migration plan --name <name>` | Writes a migration from the contract |
| `npx prisma db migrate` | Applies the committed migrations |
| `npx prisma migration status` | Shows which migrations are applied |

### Checks

There is no unit test runner. These scripts test the risky parts against real services, so run them with development keys only.

| Command | What it proves |
|---|---|
| `npm run check:db` | The database refuses invalid data |
| `npm run check:jobs` | Double sends, retries, races and crashes are safe |
| `npm run check:credits` | Nobody is ever overcharged |
| `npm run check:limits` | Rate limits hold when many requests come at once |
| `npm run check:sweep` | Late jobs are settled and refunded once |
| `npm run check:delete` | Chats and accounts are deleted completely |
| `npm run check:uploads` | Images can't be opened without permission |
| `npm run check:render` | Every size and headline renders |
| `npm run check:billing` | Clerk's plans and prices match the code |
| `npm run check:launch -- <url>` | A deployed site is set up correctly |
| `npm run check:provider -- --yes` | Image generation works. **Makes one paid image** |

### Maintenance

| Command | What it does |
|---|---|
| `npm run sweep -- --list` | Shows which owners' data and uploads the cleanup would delete, and deletes nothing |
| `npm run sweep` | Runs the daily cleanup. **Deletes data for good** |
| `npm run audit:credits` | Checks that every credit is accounted for |

## How it works

```mermaid
flowchart LR
  Browser -->|prompt| App[Next.js server]
  Browser -->|signed photo upload| Cloudinary
  App -->|who is this, which plan| Clerk
  App -->|chats, jobs, credits| DB[(PostgreSQL)]
  App -->|make and store images| Cloudinary
  Cloudinary -->|signed image links| Browser
```

What happens when someone asks for an ad:

1. **Upload.** The server signs a private address, and the browser sends the photo straight to Cloudinary.
2. **Charge and queue.** One database transaction saves the prompt, creates a job for each image and charges the credits.
3. **Generate.** After responding, the server starts each job in Cloudinary once and checks on it every 2 seconds.
4. **Show.** The open chat follows the progress and shows each ad when it is ready.
5. **Recover.** If a job fails or the server stops, the job is finished or refunded later.

The rules behind the design:

- **Data stays private.** Every query is limited to the open workspace, which is a person or a team. Images are private and need a signed link.
- **Credits always add up.** Credits only move in a transaction, and every change is recorded in a ledger.
- **Double clicks are harmless.** Each paid job has a unique key, so repeating a request never charges twice.
- **Ads are never overwritten.** Every edit is a new image linked to the one it came from.
- **AI runs only when needed.** Headlines and simple crops are drawn by the image link, at no cost.

The full list is in [`AGENTS.md`](AGENTS.md#design-invariants), and the tables are described in [`docs/data-model.md`](docs/data-model.md).

## Project structure

```text
app/            Pages, server actions and API routes
components/     Interface: ui/ has the shared parts, studio/ the main workspace
lib/            Business logic
  actions/      What each edit costs and sends
  cloudinary/   Every Cloudinary call
  data/         Every database query
  jobs/         Running, finishing and refunding jobs
prisma/         Database contract, client and sample data
migrations/     Committed database migrations
scripts/        Checks, setup and maintenance
docs/           Data model and current state
prompts/        One plan per feature, with its reasons and results
proxy.ts        Sends signed-out visitors to the sign-in page
```

In development, `/design-system` shows every component and design token.

## Deployment

The app is set up for [Vercel](https://vercel.com), and [`vercel.json`](vercel.json) holds the region and the daily cleanup schedule.

1. Add the environment variables to the Vercel project, including `CRON_SECRET`.
2. Run `npx prisma db migrate` against the production database before each release that has a migration.
3. Deploy, then run `npm run check:launch -- <url>`.

Set the `SITE_URL` variable and the `CRON_SECRET` secret in GitHub to turn on the [daily check](.github/workflows/daily-check.yml), which fails if the cleanup does. The remaining launch steps, including Clerk's production setup, are in the [launch plan](prompts/17-launch.md).

## Contributing

1. Create a branch from `main`.
2. Read [`AGENTS.md`](AGENTS.md), which holds the project's rules, decisions and known pitfalls.
3. For anything bigger than a small fix, write a plan first, using [`prompts/TEMPLATE.md`](prompts/TEMPLATE.md).
4. Run `npm run lint`, `npm run typecheck` and `npm run build`, plus the checks for the part you changed.
5. Open a pull request. `main` only accepts pull requests that pass CI.

## Documentation

| Document | What it covers |
|---|---|
| [`AGENTS.md`](AGENTS.md) | Rules, decisions, design invariants and pitfalls |
| [`docs/data-model.md`](docs/data-model.md) | Database tables and how they relate |
| [`docs/handoff-report.md`](docs/handoff-report.md) | Current state, known gaps and risks |
| [`prompts/README.md`](prompts/README.md) | Index of the feature plans |

## License

No license has been chosen yet, so all rights are reserved.
