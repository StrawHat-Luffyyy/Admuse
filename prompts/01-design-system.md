# 01 · Design system

Status: done

**Request:** "Build the design system exactly as shown in the attached image. Turn every color, font, size, radius, and glow into theme tokens, and every element into a reusable component with its states. Then add a page that shows them all. In development only, so we can compare it with the image on desktop and phone" (image = `prompt-assets/admuse-design-system.png`, 1448×1086).

## Context

The repo is still the Create Next App scaffold (Next 16.5.1, React 19.3.1, Tailwind 4.3.3 through `@tailwindcss/turbopack`, `cacheComponents` on). AGENTS.md says tokens in `app/globals.css` (`@theme`) become the single source of truth for look once a design system exists, and primitives live in `components/ui/`. Every later UI plan (sign-in, studio, pricing, profile) builds on this one. Goal: tokens plus reusable components, and a dev-only `/design-system` page that reproduces the image for a side-by-side comparison at 1440 px and 390 px.

Read: `node_modules/next/dist/docs/app/getting-started/fonts.md`, `.../api-reference/functions/not-found.md`, `.../getting-started/css.md`, `.../guides/environment-variables.md` (NODE_ENV is `development` under `next dev`, `production` for build/start). Confirmed `Space_Grotesk` and `Inter` exist in `next/font/google`. `sharp` is already installed (via Next), so the photo crops need no new tool.

## Out of scope

Real app header data (credits, avatar), auth, routing of nav links, the home page scaffold (`app/page.tsx` stays as is), dark mode.

## Decisions

- Icons: **lucide-react** (user's choice). Pinned exact version.
- Photos: **cropped from the design PNG** into `public/design-system/` (user's choice): hero portrait, perfume, lily, silk, avatar. Exact match, low resolution, used only on the dev page. No remote image host needed.
- Fonts: **Space Grotesk** (display, nav labels, hex codes, small caps labels) and **Inter** (body), only the two the image names (user's choice). Both through `next/font/google` with CSS variables.
- Variants: **clsx + tailwind-merge + class-variance-authority** (user's choice), exposed as `cn()` in `lib/cn.ts`. tailwind-merge is extended with our custom font-size, shadow and radius tokens so `text-h1` and `text-ink` don't get merged away (a known tailwind-merge trap with custom names).
- Logo: an inline SVG component approximating the mint/teal mark plus the "AdMuse" wordmark in Space Grotesk, not a crop, because the real app header needs it crisp at every size.
- Light theme only: drop the scaffold's `prefers-color-scheme: dark` block; the image has no dark mode.
- Dev only: `app/design-system/page.tsx` calls `notFound()` when `process.env.NODE_ENV === "production"`. That gives a 404 with `noindex` in `next start` and on Vercel, without touching `next.config.ts`. When `proxy.ts` arrives with auth, its allow list must not include `/design-system` in production (noted for that plan).
- Header data on the dev page ("240 CREDITS", avatar) is passed as props from the page, marked as sample values; the components never hold fake data.
- Values the image doesn't state exactly (border width, muted text, panel surface, shadows) are **proposed tokens**, listed below, picked by eye from the image.

## Design

- **Principle:** one source of truth for look: every visual value is a `@theme` token, components only reference tokens, and the page only composes components.
- **Data:** none. No schema, no migration.
- **Flow:** `next dev` → `/design-system` → server component page → `components/ui/*` (server components, except the password input's eye toggle, the checkbox and the aspect toggle, which are small client components) → tokens in `app/globals.css`.
- **Invariants:** none of the ten touched (no user data, credits, jobs or Cloudinary). Rule "No raw colors, fonts or radii outside `app/globals.css`" is the one this plan establishes.
- **Failure modes:** a production deploy reaching the page → `notFound()` returns 404. A Google Fonts fetch failure at build → Next falls back to the `fallback` stack set on each font.
- **Trade-offs:** chose cva variant maps over hand-written conditional strings, because each component has 3 to 5 variants and several states; rejected a full shadcn install, because its Radix components and token names don't match this image and would need restyling anyway.

### Tokens (`app/globals.css`, `@theme`)

| Group | Tokens | Value |
|---|---|---|
| Color (image) | `cream`, `ink`, `mint`, `teal`, `yellow` | `#FAF6ED`, `#0B0F1A`, `#CDEFE4`, `#6ECFC0`, `#FFD45C` |
| Color (proposed) | `surface` (panel fill), `line` (borders), `muted` (secondary text), `subtle` (Free pill / ghost hover) | `#FDFBF6`, ink at ~85%, ink at ~60%, ink at ~6% |
| Font | `font-display`, `font-sans` | Space Grotesk, Inter |
| Size (image) | `text-h1` 48/bold, `text-h2` 24/semibold, `text-body` 16/regular | with line heights |
| Size (proposed) | `text-hero` (~80, "DESIGN SYSTEM"), `text-section` (~24 bold caps panel titles), `text-label` (14 caps, tracking), `text-caption` (12), `text-eyebrow` (~20, wide tracking "THE VISUAL LANGUAGE…") | |
| Radius (proposed) | `rounded-sm` 8, `rounded-md` 12, `rounded-lg` 16 (panels, cards), `rounded-xl` 24 (hero image, header), `rounded-full` (buttons, pills) | |
| Border | `border-hairline` 1.5 px | |
| Spacing | 8 pt system from the image: 8, 16, 24, 32, 48, using Tailwind's default 4 px base (`2, 4, 6, 8, 12`) | |
| Glow / shadow (proposed) | `shadow-glow-teal` (focus ring and hero streaks), `shadow-glow-yellow` (action hover), `shadow-panel` (soft lift on panels), plus a `bg-glow-streak` gradient utility for the blurred teal streaks | |

Every proposed value gets a comment `/* proposed: not stated in the image */`.

### Components (`components/ui/`, each with its states)

- `Button`: variants primary (ink, sparkle icon), action (yellow, bolt), secondary (outline), ghost (mint), outline-icon (Export, Add); states default, hover, focus-visible (teal glow), active, disabled, loading.
- `Pill`: pro (mint + bolt), free (subtle), new (outline), ai-enhanced (teal dot), generated (cube icon).
- `AspectToggle`: 1:1, 4:5, 16:9 as a radio group (selected = mint); keyboard arrows.
- `Input` with leading icon; `PasswordInput` with eye toggle; states default, focus glow, error (message), disabled.
- `Checkbox` (teal when checked), with label; checked, unchecked, focus, disabled.
- `Panel` (titled section container with hairline border), `ActionCard` (icon tile, title, description, arrow button; hover lift).
- `ImageTile` (rounded photo with fixed aspect).
- `NavItem` (vertical menu row: active yellow, default outline, hover).
- `IconButton`: round (bell) and rounded-square (upload, download, edit, trash, heart); hover, focus, active (heart filled), disabled.
- `CornerFrame` (the four corner brackets), `Barcode` (decorative), `Divider`.
- App pieces in `components/`: `Logo`, `AppHeader` (logo, Studio / Pricing links with active black pill, credits pill, bell, avatar + chevron), `CreditsPill`, `Avatar`. Credits and avatar come in as props.

### Page (`app/design-system/page.tsx` + `app/design-system/_components/`)

Top half reproduces the image in the same order: header, hero (corner frame, title, eyebrow, teal streaks, portrait, side menu with barcode), then the grid of panels: Color palette (swatches with name and hex, rendered from the token list), Typography (specimen), Buttons, Pills/Tags, Form elements, Cards, Image styles, Navigation, Other elements, Spacing (8/16/24/32/48 squares). Below it a "States" section shows every variant of every component in each state side by side (hover and focus shown with a forced-state class on a static copy).

Phone (390 px), derived since the image is desktop only:
- Header: logo, credits pill and avatar on row one; Studio / Pricing move to a second row; bell hidden under `sm`.
- Hero: title and eyebrow stacked above the portrait; side menu becomes a horizontal row; barcode hidden.
- Panels: one column; Typography stacks its three columns; Buttons stay two columns; Image styles stay three across.

## Cost

0 generations. No Cloudinary, Clerk or database calls.

## Steps

- [x] 1. Copy this plan to `prompts/01-design-system.md` (status `approved`) and add its line to `prompts/README.md`. Add `"typecheck": "tsc --noEmit"` to `package.json`. (check: `npm run typecheck` passes on the scaffold) — commit.
- [x] 2. Install pinned `lucide-react`, `clsx`, `tailwind-merge`, `class-variance-authority`; add `lib/cn.ts` with the extended tailwind-merge. (check: typecheck, lint) — commit.
- [x] 3. Tokens in `app/globals.css`; fonts and `AdMuse` metadata in `app/layout.tsx`; body uses `bg-cream text-ink font-sans`. (check: build passes; a token class renders the right value in the browser) — commit.
- [x] 4. Crop the five photos from `prompt-assets/admuse-design-system.png` with a throwaway sharp script in the scratchpad into `public/design-system/{hero,perfume,lily,silk,avatar}.png`. (check: open each, framing matches the image) — commit the PNGs only.
- [x] 5. Primitives in `components/ui/` with all variants and states. (check: typecheck, lint; `grep` finds no hex, `rgb(` or arbitrary `[..px]` radius/color outside `app/globals.css`) — commit.
- [x] 6. `Logo`, `AppHeader`, `CreditsPill`, `Avatar`. (check: typecheck) — commit.
- [x] 7. `/design-system` page, replica half then States half, with the phone layout. (check: renders under `npm run dev`) — commit.
- [x] 8. Compare loop: screenshot at 1440 and 390, list differences against the image, fix, repeat until only the listed known gaps remain. — commit.
- [x] 9. Close out: `## Result`, `## What we learned`, status `done`, index updated; propose AGENTS.md lines (token names, `cn()` and its merge config, icon library, dev-only page rule) and remove the stale "Current state" lines in CLAUDE.md, asking before saving.

## Files

- Create: `lib/cn.ts`, `components/ui/{button,pill,aspect-toggle,input,password-input,checkbox,panel,action-card,image-tile,nav-item,icon-button,corner-frame,barcode,divider}.tsx`, `components/{logo,app-header,credits-pill,avatar}.tsx`, `app/design-system/page.tsx`, `app/design-system/_components/*`, `public/design-system/*.png`, `prompts/01-design-system.md`.
- Change: `app/globals.css`, `app/layout.tsx`, `package.json` (+ lock), `prompts/README.md`.

## Acceptance criteria

- WHEN `npm run dev` is running and a user opens `/design-system`, THE APP SHALL show every element of the image in the same layout, colors, type, radii, icons and copy.
- WHEN the page is opened at 390 px, THE APP SHALL show every element in one readable column without horizontal scrolling.
- WHEN the app runs from `npm run build && npm start`, THE APP SHALL answer `/design-system` with 404.
- WHEN a component is tabbed to, THE APP SHALL show the teal focus glow.
- THE CODE SHALL contain no raw colors, fonts or radii outside `app/globals.css`.

## Verification

- `npm run lint`, `npm run typecheck`, `npm run build` pass.
- Built-in browser: `/design-system` at 1440 px and 390 px next to `prompt-assets/admuse-design-system.png`; list every difference and fix or explain it.
- Keyboard: tab through the page; focus glow visible on every interactive element; aspect toggle moves with arrow keys; eye toggle shows and hides the password.
- Principle check: change `--color-teal` once in `app/globals.css` and confirm the swatch, Pro pill, checkbox, focus glow and streaks all follow, then revert.
- Production check: `npm run build && npm start`, then `curl -s -o /dev/null -w "%{http_code}" localhost:3000/design-system` prints `404`.

## Risks and open questions

- The hero headline in the image looks chunkier and more stencil-like than Space Grotesk Bold; with only the two named fonts it will read slightly lighter. Listed as a known gap at close-out.
- Cropped photos are about 130 px wide for the tiles, so they look soft on retina; fine for this comparison page only.
- Proposed tokens are eyeballed and may shift during the compare loop.

## Result

Shipped as planned on branch `feat/01-design-system`: tokens in `app/globals.css`, `cn()` in `lib/cn.ts`, 14 primitives in `components/ui/`, `Logo`, `AppHeader`, `CreditsPill` and `Avatar` in `components/`, and the dev-only `/design-system` page (replica of the image, then a States section).

How it differed from the plan, and why:
- Tailwind's default color, font, text, radius and shadow scales are switched off (`--color-*: initial` and so on), so a raw `bg-zinc-50` simply doesn't exist. That enforces the "tokens only" rule at build time. The scaffold `app/page.tsx` loses its colors as a result; it is replaced by a later plan.
- Two more proposed tokens: `--color-danger` (input errors; the image has no error color) and `--text-specimen` (the "Aa").
- `Checkbox` is a restyled native input and needs no client JavaScript. Only `AspectToggle`, `PasswordInput` and the swatch `TokenHex` label are client components.
- Swatch hex labels read the live token value, so they can't drift. The CSS minifier shortens `#ff00aa` to `#f0a`, so the label expands short hex again.
- The first token check failed: the glow shadows had the teal written as `rgb()` and stayed teal. They now use `color-mix()` on `var(--color-teal)` and `var(--color-yellow)`, and the check passes.
- On phones the credits pill shows only the number (the word is `sr-only`), so the header fits on two rows.
- The browser pane could not start the dev server from `.claude/launch.json` (it looked in the parent folder), so the server ran from a background shell instead.

Known gaps against the image: the hero headline is a little lighter than the image's chunkier display face, the logo mark is an approximation, the cropped photos are soft on retina, and the "H1 HEADLINE" specimen is shown at its true 48 px, so it is larger than in the image.

Verified: lint, typecheck and build pass. No horizontal scroll at 390 px or 1440 px. Arrow keys move the aspect toggle, the eye shows and hides the password, Tab shows the teal glow. Changing `--color-teal` once recolored the swatch and its label, checkbox, streaks, logo, credits bolt and focus glow. `next start` answers `/design-system` with 404 and `noindex`; `next dev` answers 200. Spent 0 generations.

One prompt that would have produced this in one pass: "Build the design system in prompt-assets/admuse-design-system.png as @theme tokens (switch off Tailwind's default scales) and cva components with lucide icons, Space Grotesk and Inter, photos cropped from the PNG, and a dev-only /design-system page that replicates the image and then shows every state; every shadow must reference color tokens."

## What we learned

A design system is only a single source of truth if nothing else can produce a look: switching off the framework's default scales turns "use tokens" from a convention into something the build enforces. Derived values (shadows, glows, labels) are where tokens quietly leak, so test the principle by changing one token and watching what doesn't follow.
