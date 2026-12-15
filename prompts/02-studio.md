# 02 · Studio

Status: done

**Request:** "Build the studio from the desk design using only a design system components. Include that chat sidebar with a new chat, a conversation with variations, the preview, resize, and download, and how an ad looks like while waiting, generating, done, or failed. The design shows one page, so build the empty state with product upload and prompt box from the same components and show me what you choose. Use sample data with a small data layer for now so we can swap in real database layer later without touching the components and make it work on phones." (image = `prompt-assets/admuse-studio.png`, 1448×1086)

## Goal

A user opens `/studio`, sees their chats in a sidebar, starts a new chat from an empty state (product photo + prompt), reads a conversation whose assistant replies carry 2 to 4 ad variations in one of four states (Waiting, Generating, Done, Failed), picks one, sees it large, switches it between 1:1, 4:5 and 16:9, and downloads it. Everything reads from a small data layer over in-memory sample data, so the database plan replaces `lib/data/` only. Works at 1440 px and 390 px.

## Out of scope

Real auth (Clerk), Prisma, Cloudinary upload and generation, jobs and polling, credits charging, headline, chat rename/delete (the "…" row menu), notifications, `app/page.tsx`.

## Decisions

- Photos: **crop + stock** (user's choice). Perfume preview, its three variations and the sidebar perfume thumb are cropped from `admuse-studio.png` into `public/sample/` with a throwaway sharp script in the scratchpad. The other four chats use Unsplash photos, listed by URL in `lib/data/sample-data.ts` with a `// placeholder: stock` comment; `images.unsplash.com` added to `images.remotePatterns` in `next.config.ts`.
- Generate: **save, stay Waiting** (user's choice). Sending saves the user message and an assistant message with N variation tiles in `queued` that stay there until the jobs plan. No fake provider, no timers. Sample chats seed the other states: Perfume = Done (matches the design), Sneaker = Generating, Headphone = 2 Done + 1 Failed, Skincare = Waiting, Coffee = Done.
- Upload before Cloudinary: the picked file is validated in the browser (JPG/PNG/WebP, ≤ 10 MB) and previewed from an object URL only; it is never sent to the server (Server Actions cap bodies at 1 MB, and the real path is a signed browser upload to Cloudinary). The new chat stores a sample product photo marked `sample: true`, shown with a small "Sample" pill.
- Phone: **drawer + sheet** (user's choice). Below `lg` (1024 px) the chat list moves into a left drawer opened from a "Chats" icon button, the conversation is the main view, and tapping a variation opens a full-screen preview sheet with resize and download. At `lg` and up, three columns as in the design.
- Variation count: the sample user is on Pro, so new chats get 4 tiles (from `getUsage().maxVariations`, the seam for `lib/entitlements.ts`). The seeded Perfume chat keeps 3 to match the design.
- Edit pill: switches the composer to edit mode for the selected variation; sending adds one `queued` tile whose parent is that variation. Resize pill and button open the aspect toggle in the preview (the sheet on phones). New chat goes to `/studio`.
- Resize is presentation only: the preview box takes the ratio and crops with `object-cover`, standing in for the signed crop URL (invariant 7). Download uses `variation.downloads[ratio]`; sample data points every ratio at the original file, so the downloaded file is uncropped until Cloudinary lands (a known gap, written in the data file).
- Auth stub: `lib/auth.ts` exports `requireUserId()` that calls `await connection()` and returns `"user_sample"`. It is the first line of every page, layout and action now, so the Clerk plan only changes its body.
- Validation: **adds `zod` (pinned exact)** for action input, per invariant 9. This is the one new dependency; approving the plan approves it.
- The "…" row menu is left out (no rename/delete yet) and listed as a known gap rather than shown as a dead button.
- Times: stored as ISO strings; a tiny client `LocalTime` formats "10:24" for today and "Oct 26" otherwise, so the server never calls `new Date()` in render.

## Context

Read: `prompts/01-design-system.md`, `app/globals.css`, every file in `components/ui/` and `components/`, `lib/cn.ts`, `app/layout.tsx`, `next.config.ts`, `package.json`. Next docs: `app/api-reference/file-conventions/dynamic-routes.md` (with Cache Components, param access sits inside `<Suspense>`), `app/getting-started/mutating-data.md` (`refresh()` from `next/cache` after a mutation, before `redirect()`). Builds on plan 01's tokens and primitives.

## Design

- **Principle:** components depend on a data interface, not a data source. `components/studio/*` import only types from `lib/data/types.ts`; pages call `lib/data/studio.ts`; only `lib/data/sample-store.ts` knows the data is in memory.
- **Data:** no schema, no migration. Types in `lib/data/types.ts`:
  - `ImageRef { src, alt, width, height, sample? }`
  - `Variation { id, status: "queued" | "running" | "succeeded" | "failed", image?: ImageRef, downloads?: Record<AspectRatio, string>, error?: string, parentId?: string }`
  - `Message { id, role: "user" | "assistant", text, createdAt, variations: Variation[] }`
  - `ChatSummary { id, title, thumbnail: ImageRef, updatedAt }`, `Chat extends ChatSummary { product: ImageRef, selectedVariationId: string | null, messages: Message[] }`
  - `Usage { used, limit, maxVariations }`
  - Functions in `lib/data/studio.ts`, every one takes `userId` first: `listChats`, `getChat` (null when missing or not yours), `getUsage`, `createChat(userId, { prompt })`, `sendMessage(userId, chatId, { prompt, mode, parentId? })`, `selectVariation(userId, chatId, variationId)`. Store lives on `globalThis` so hot reload keeps it, and seeds one chat owned by `user_other` to prove ownership.
- **Flow:** `/studio/[chatId]` → layout: `requireUserId()` → `listChats`, `getUsage` → `AppHeader` + sidebar. Page (in `<Suspense>`): `await params` → `getChat` → `notFound()` if null → `Conversation` + `PreviewPanel`. Send: `Composer` form → server action `sendMessageAction` → `requireUserId()` → zod parse → `sendMessage` → `refresh()`. Select: tile click → `useOptimistic` → `selectVariationAction`. New chat: `createChatAction` → `createChat` → `refresh()` → `redirect('/studio/<id>')`. No network calls, no transactions.
- **Invariants:** 1 (every data function filters by `userId`; another user's chat is a 404), 6 (only `selectedVariationId` changes in place), 9 (zod on every action). 2, 3, 4, 5, 7, 8, 10 not touched: nothing is charged and no job starts; queued tiles cost nothing because no `Generation` exists yet.
- **Failure modes:** unknown or foreign chat id → 404. Invalid action input → the action returns a field error shown under the composer. A thrown render error → `app/studio/error.tsx` with a Retry button. Server restart → sample store reseeds (sample data only).
- **Trade-offs:** chose an in-memory store behind async functions with the final signatures over static JSON imports, because the pages and actions then already await, scope by user and handle null exactly as Prisma will; rejected a client-side store, because it would put data logic in components and need rewriting.

### Layout (desktop, from the image)

- `AppHeader active="studio"` with credits = `limit - used` and the sample avatar.
- Three `CornerFrame` panels on a `lg:grid-cols-[300px_1fr_490px]` grid, `gap-4`, filling the viewport height under the header; each panel scrolls on its own.
- **Sidebar:** `Button variant="ghost" icon={Plus}` "New chat" full width (mint, hairline border); "RECENT" label (`text-nav` caps, muted); `Divider`; rows of `ImageTile` 64 px + title (`text-body-sm` medium) + `LocalTime` (caption); active row `bg-mint rounded-md`; rows separated by dividers; `Barcode` bottom-left.
- **Conversation:** `Pill tone="subtle" icon={Zap}` "AI product ad generator"; messages = round avatar (user: mint circle + `User` icon; assistant: `Logo markOnly` in a surface circle) + bubble (`rounded-lg border-hairline border-line/60 bg-surface`, body text, time bottom-right in `font-display text-caption`); variation strip under assistant messages (square `VariationTile`s, selected = `border-2 border-teal`); composer = pill input with leading `+` (attach) and trailing send `IconButton`; action row `Generate` (action, `Sparkles`), `Edit` (secondary, `Pencil`), `Resize` (secondary, `Crop`), `New chat` (secondary, `Plus`).
- **Preview:** large `ImageTile` in an aspect box (default 4:5 to match the design), vertical `Barcode` on the right edge, thumbnail row of the selected message's variations, `AspectToggle` shown when Resize is on, buttons `Edit` (secondary), `Resize` (secondary), `Download` (action, `Download` icon; a link with `download`).

### Variation states (`VariationTile`, also used large in the preview)

| Status | Look |
|---|---|
| Waiting (`queued`) | `bg-subtle` tile, hairline border, `Clock` icon, "Waiting" caption |
| Generating (`running`) | `Skeleton` shimmer, spinning `LoaderCircle`, "Generating" caption |
| Done (`succeeded`) | the image; selectable |
| Failed (`failed`) | `bg-subtle`, `TriangleAlert` in `text-danger`, "Failed", caption "Credit refunded", small "Try again" button (re-sends the prompt as a new message) |

Only Done tiles are selectable; Download and Resize are disabled unless the selected one is Done.

### Empty state (`/studio`, my choice)

Same three panels, same components:
- Sidebar as usual, no row active.
- Middle: the "AI product ad generator" pill; an assistant bubble "Upload a product photo and describe the ad. I'll make up to 4 variations."; a `ProductUpload` card (hairline `rounded-lg`, mint `rounded-sm` icon tile with `ImageUp` like `ActionCard`, "Upload product photo", caption "JPG, PNG or WebP, up to 10 MB", secondary "Choose file" button; after picking, an `ImageTile` preview with a "Replace" `IconButton` and the "Sample" note); then the same `Composer` with placeholder "Describe your ad…" and the action row with only Generate enabled (needs photo + prompt).
- Preview: `CornerFrame` around an empty 4:5 `bg-subtle` box with `ImageIcon` and "Your ad appears here", buttons disabled.

### Phone (390 px, derived)

- Header keeps plan 01's phone layout.
- A studio bar under it: `IconButton` "Chats" (`PanelLeft`) + chat title.
- Chats drawer: new `Sheet side="left"` (native `<dialog>`), holding the same sidebar.
- Conversation full width; composer and action row stick to the bottom; action row scrolls sideways if needed.
- Tapping a Done tile selects it and opens `Sheet side="full"` with the preview panel content.
- Empty state: upload card and composer stack; the preview box is hidden.

### New primitives and tokens (added to `/design-system` States too)

- `components/ui/skeleton.tsx`: shimmer block. Proposed token `--animate-shimmer` + `@keyframes shimmer`, gradient through `color-mix()` on `--color-subtle`/`--color-surface`.
- `components/ui/sheet.tsx` (client): native `<dialog>` with `side: "left" | "full"`, close button, closes on Esc and backdrop.
- `Input`: new `shape: "pill"` variant (`rounded-full h-12`, room for leading and trailing buttons).
- `lib/cn.ts`: add any new token names.

## Cost

0 generations. No Cloudinary, Clerk or database calls.

## Steps

- [x] 1. Branch `feat/02-studio`; copy this plan to `prompts/02-studio.md` (status `approved`), add its line to `prompts/README.md`. — commit.
- [x] 2. Install pinned `zod`. Add `lib/auth.ts` stub, `lib/data/types.ts`, `lib/data/sample-data.ts`, `lib/data/sample-store.ts`, `lib/data/studio.ts`. (check: typecheck, lint) — commit.
- [x] 3. Crop studio photos into `public/sample/`, pick the Unsplash photos, allow the host in `next.config.ts`. (check: open each crop; stock URLs load) — commit.
- [x] 4. Primitives: `Skeleton`, `Sheet`, `Input shape="pill"`, shimmer token, `cn` list; States on `/design-system`. (check: typecheck, lint, page renders) — commit.
- [x] 5. `components/studio/`: `chat-sidebar`, `chat-list-item` (client, active from `useParams`), `local-time`, `message-bubble`, `variation-tile`, `variation-strip`, `composer` (client, `useActionState`), `action-row`, `preview-panel` (client: selection, ratio, download), `product-upload` (client), `empty-preview`, `chats-drawer`, `preview-sheet`. (check: no hex, `rgb(` or arbitrary radius/color; `grep "lib/data/" components/studio` shows only `types`) — commit.
- [x] 6. Routes and actions: `app/studio/layout.tsx`, `page.tsx` (empty state), `[chatId]/page.tsx`, `error.tsx`, `actions.ts` (zod, `refresh()`, `redirect()`), Suspense fallbacks built from `Skeleton`. (check: build passes; every state reachable in the browser) — commit.
- [x] 7. Compare loop: screenshots at 1440 and 390 against the design, list differences, fix, repeat. — commit.
- [x] 8. Close out: `## Result`, `## What we learned`, status `done`, index; propose AGENTS.md/CLAUDE.md lines (data layer seam, auth stub, sample store), asking before saving.

## Files

- Create: `lib/auth.ts`, `lib/data/{types,sample-data,sample-store,studio}.ts`, `components/ui/{skeleton,sheet}.tsx`, `components/studio/*.tsx`, `app/studio/{layout,page,error,actions}.tsx|ts`, `app/studio/[chatId]/page.tsx`, `public/sample/*.png`, `prompts/02-studio.md`.
- Change: `app/globals.css`, `components/ui/input.tsx`, `lib/cn.ts`, `next.config.ts`, `app/design-system/_components/states.tsx`, `package.json` (+ lock), `prompts/README.md`.

## Acceptance criteria

- WHEN a user opens `/studio/<perfume id>` at 1440 px, THE APP SHALL match the design in layout, spacing, colors, type, radii, icons and copy.
- WHEN a user opens `/studio`, THE APP SHALL show the empty state, and Generate SHALL stay disabled until a valid photo and a prompt are given.
- WHEN a user picks a file that is not JPG/PNG/WebP or is over 10 MB, THE APP SHALL refuse it with a message.
- WHEN a user sends a prompt, THE APP SHALL show their message and a reply with 4 Waiting tiles, and the chat SHALL appear in the sidebar.
- WHEN a variation is Waiting, Generating, Done or Failed, THE APP SHALL show that state's look in the strip and in the preview.
- WHEN a user picks a ratio, THE APP SHALL reshape the preview, and Download SHALL fetch that variation.
- WHEN a user opens a chat id that is not theirs or does not exist, THE APP SHALL answer 404.
- WHEN the page is 390 px wide, THE APP SHALL show no horizontal scroll, open chats in a drawer and the preview in a full-screen sheet.

## Verification

- `npm run lint`, `npm run typecheck`, `npm run build` pass.
- Browser pane at 1440 and 390: perfume chat vs `prompt-assets/admuse-studio.png`; each sample chat for each state; empty state; drawer and sheet; keyboard (Tab glow, Esc closes sheets, arrows move the aspect toggle).
- Principle check 1 (seam): `grep -rn "lib/data/" components/` lists only `lib/data/types` imports.
- Principle check 2 (ownership): open the seeded `user_other` chat id → 404, same as a random id.
- Send a prompt, reload: message and Waiting tiles persist (store on `globalThis`).

## Risks and open questions

- Variations 2 and 3 of the perfume chat are cropped from ~150 px tiles, so they look soft when large. Known gap.
- Unsplash photos are placeholders and must be replaced or dropped when real data lands.
- Downloaded files are uncropped in sample mode.
- `<dialog>` styling of the backdrop needs `::backdrop` with a token color; check in both browsers the pane offers.

## Result

Shipped on branch `feat/02-studio`: `/studio` (empty state) and `/studio/[chatId]` over a data layer in `lib/data/` (types, sample data, in-memory store, and `studio.ts` with the final signatures), an auth stub in `lib/auth.ts`, server actions in `app/studio/actions.ts` (zod), 13 studio components in `components/studio/`, and two new primitives (`Skeleton`, `Sheet`) plus a pill `Input` and the `animate-shimmer` token, all shown on `/design-system`.

How it differed from the plan, and why:
- Unsplash originals are up to 6 MB and the image optimizer timed out on one (504). Stock URLs now carry a fixed `?w=1600&q=80`, and `remotePatterns` matches that exact query.
- The sample store is keyed by a `SEED_VERSION`, so a running dev server picks up a changed seed without a restart.
- The studio layout stays static and each data part (`StudioHeader`, `StudioChats`, the page content) calls `requireUserId()` inside its own `<Suspense>`, because Cache Components refuses request data outside a boundary.
- A foreign or missing chat renders the same not-found panel with `noindex`, and none of the chat is sent, but the HTTP status is 200: with Cache Components the shell streams first, and the Next docs say a later `notFound()` keeps 200. A real 404 status would need the check before the shell (in `proxy.ts`), which the auth plan can decide.
- Action rows compact to `px-4` buttons and wrap on desktop; on phones they scroll sideways without a scrollbar.
- `ActionState` lives in `lib/action-state.ts`, because a `"use server"` file should only export async functions.
- Components get server actions as props from the pages, so `components/studio/` imports nothing from `app/` or `lib/data/` except types.

Known gaps against the design: the "…" row menu is left out; perfume variations 2 and 3 are soft when large (cropped from 122 px tiles); chat and sidebar text is 16 px where the design reads closer to 18 px; downloads are the uncropped original in sample mode, and cross-origin stock downloads open in a tab instead of saving.

Verified: lint, typecheck and build pass; no raw colors or radii in new code; `grep "@/lib/data/" components` finds only `types`. In the browser at 1440: all four states, select (kept by the server: it survived the refresh after sending an edit), resize 1:1/4:5/16:9, edit mode sends one Waiting tile tied to the selected ad, a new chat from the empty state adds 4 Waiting tiles and a sidebar row. At 390: no horizontal scroll, drawer and preview sheet open, Esc closes them. Spent 0 generations.

One prompt that would have produced this in one pass: "Build the studio from prompt-assets/admuse-studio.png with only components/ui primitives, behind a lib/data interface (types only in components) over an in-memory sample store; four tile states, empty state with a browser-only upload preview, drawer and full-screen sheet below lg, perfume crops from the PNG and sized Unsplash placeholders."

## What we learned

A data seam is real only when the UI can't see past it: components that take typed props and actions as arguments, with every data function taking `userId` and returning null for "not yours", make the database swap a change to one folder. The framework's streaming model decides what "404" means, so ownership has to be proved by what is sent, not by the status code.

## Follow-up: supplied sample photos

The Unsplash placeholders are gone. Product photos and ads supplied by the user are in `public/sample/` (`*-product.webp`, `*-ad.webp`), and `next.config.ts` no longer allows a remote image host. Perfume variations 2 and 3 are still the crops from the design. The seed now shows two states in some chats (Sneaker: Done then Generating; Skincare: Done then Waiting; Headphone: Done and Failed), and Skincare uses its ad as the thumbnail because no product photo was supplied. Between 1024 and 1280 px the chat list now moves to the drawer, because three columns left the conversation about 150 px wide. Small Failed tiles hide the refund line on phones so Try again fits.
