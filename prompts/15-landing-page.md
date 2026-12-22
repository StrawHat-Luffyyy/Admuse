# 15 · Landing page

Status: done

<!-- review → approved → done, or dropped. Only the user approves. -->

**Request:** "Write plan 15 for the landing page"

## Goal

A visitor who opens `/` sees what AdMuse does, with real images made by it, and can start free or look at the prices. Today they land on the sign-in form without a word about the product. Someone already signed in still goes straight to the studio.

## Out of scope

- A production setup, a domain, analytics and a cookie notice.
- Privacy and terms pages. They need the user's own text, and they are needed before launch (see Risks).
- Testimonials, customer logos and usage numbers, because there are none.
- A questions section, more products in the examples, and any change to `/pricing`, `/sign-in` or `/sign-up`.

## Decisions

Answered by the user on 2026-12-22:

- **Design:** built from the design system and the existing pages, because there is no landing page image in `prompt-assets/`. The Page section below is the design.
- **Pictures:** the real headphones chain from the test account. The pairs in `public/sample/` show different products in the photo and in the ad, so a before and after with them would be a false claim.
- **Signed in:** `/` goes to `/studio`, as today, so the logo in the app keeps working.
- **Length:** five parts: hero, the chain, sizes and headline, plans in brief, closing.

Defaults picked:

- **The redirect moves from the page to `proxy.ts`,** which already does the same for `/sign-in`. The page then depends on nobody and is prebuilt whole, with no `requireWorkspace()` and no query. It shows no private data, so the optimistic check is enough.
- **Pictures are files in `public/landing/`,** not signed Cloudinary URLs. Signed URLs of private images never expire, and the page would break if the test account were deleted.
- **The header has "Sign in" in place of the bell,** because a visitor has no notifications. Only on this page.
- **Numbers come from `lib/plans.ts`,** as on `/pricing`, so the page can't promise something else.
- **Every prompt on the page is the one that made the picture.** The pictures are only resized and compressed.
- **No dependency, no animation library.** The only motion is a crossfade between scenes, off under reduced motion.

## Context

- Code read: `app/page.tsx`, `app/layout.tsx`, `proxy.ts`, `app/pricing/page.tsx`, `components/app-header.tsx`, `components/auth/auth-shell.tsx`, `components/pricing/`, `components/ui/`, `lib/plans.ts`, `lib/cloudinary/render.ts`, `app/globals.css`.
- Designs looked at: `admuse-design-system.png` and `admuse-studio.png`.
- Bundled Next.js docs, under `node_modules/next/dist/docs/app/api-reference/`: `functions/generate-metadata.md` (`metadataBase`), `file-conventions/metadata/{opengraph-image,robots,sitemap}.md`.
- Skill: `impeccable`, its guide for shaping a page. Its launcher was not run, because it would download a program.
- Builds on plans 01 (design system), 03 (`proxy.ts`), 09 (sizes and headline) and 10 (pricing).
- **Found while planning:** signed out, `/robots.txt` and `/sitemap.xml` answer 307 to `/sign-in`, because the proxy's matcher doesn't skip `.txt` and `.xml`. Search engines could read neither.

## Page

**Idea.** In four images of the chain the headphones sit in the same place, and only the scene changes. So the page's main moment is one frame where the visitor picks a prompt and the world around the product changes.

**Frame.** Like `/pricing`: page padding `p-3 sm:p-4 lg:p-6`, `gap-6 lg:gap-8`, content at most `max-w-7xl`, tokens only, no new ones. Headings are `font-display uppercase`. The h1 is `text-h1 lg:text-title`, each h2 is `text-section lg:text-h1`. Yellow (`action`) is used only for "Start free".

| # | Part | What it shows |
|---|------|---------------|
| 0 | Header | `AppHeader visitor`: logo, Studio, Pricing, and a `secondary` "Sign in" link to `/sign-in` where the bell and the account menu usually are |
| 1 | Hero | `CornerFrame`, two columns from `lg`. Left: mint `Pill` "AI product ad generator", the h1, one line, two buttons, one small line. Right: the close-up ad, square, `rounded-xl`, about 560 px. The product photo (about 180 px, cream border) overlaps its lower left corner with a `Pill` "Your photo". Below it, the prompt in a bubble like the studio's. One `glow-streak` behind |
| 2 | The chain | Two columns from `lg`. Left: h2, one line, four prompts as a radio group. Each is a bordered card with a small label (Generate, Edit, Remove, Background) and the prompt. The chosen card is mint. Right: the square frame, about 600 px, with the four scenes stacked and only the chosen one visible |
| 3 | Sizes and headline | h2, one line, then the same ad three times at one height: 1:1, 4:5 and 16:9, with the headline "Hear every detail" drawn by the app. Each has a `Pill` with its size |
| 4 | Plans | h2, one line, then three `Panel`s with name, price, generations a month and variations per prompt, and a `secondary` link "Compare plans" to `/pricing` |
| 5 | Closing | `CornerFrame`, centered: h2 and "Start free" |
| 6 | Footer | As on `/pricing`: `Barcode`, links to Pricing and Sign in, "AdMuse / Home" |

**Copy.**

| Where | Text |
|-------|------|
| h1 | One photo. / Many ads. |
| Hero line | Upload a product photo and say what you want. AdMuse makes the ad, and you change it by chatting. |
| Buttons | Start free (`/sign-up`), See plans (`/pricing`) |
| Small line | {free.generations} generations a month on Free. No card needed. |
| Chain h2 | Same headphones. Four prompts. |
| Chain line | Real AdMuse images, all from the photo above. Pick a prompt. |
| Prompt 1 | Generate: Late night city apartment, moody blue light, premium feel |
| Prompt 2 | Edit: Turn on the desk lamp so it gives a warm golden glow from the left |
| Prompt 3 | Remove: The mug |
| Prompt 4 | Background: A bright sunlit white marble table, soft shadows |
| Sizes h2 | Ready to post |
| Sizes line | Add a headline and pick a size. 1:1 and 4:5 are free. For 16:9, AI paints more of the scene on both sides, which uses 1 generation. |
| Plans h2 | Start free, grow later |
| Closing h2 | What are you selling? |

**Pictures.** All from Ada's chat "Late night city apartment", saved as WebP at quality 85 without enlarging:

| File in `public/landing/` | From | Used in |
|---|---|---|
| `product.webp` | the product photo, 1448×1086 | hero |
| `ad.webp` | the first ad, close up (`733336c5`), 1024×1024 | hero |
| `scene-night.webp` | the second ad (`df6ad85a`) | chain 1 |
| `scene-lamp.webp` | Edit of it (`c802e0ad`) | chain 2 |
| `scene-no-mug.webp` | Remove, from the Edit (`e84fb723`) | chain 3 |
| `scene-marble.webp` | Background, from the second ad (`9556e70d`) | chain 4 |
| `size-1x1.webp`, `size-4x5.webp`, `size-16x9.webp` | the Edit, through `renderAd()` with the headline. 16:9 needs one real fill | sizes |

**Phones (390 px).** One column in the same order. The hero ad comes after the buttons. In the chain the frame comes first and the prompts under it, so a tap changes something the visitor can see. The three sizes stack, and the plans become three rows. Buttons are at least 44 px high.

**Accessibility.** The prompts are real radio inputs in a `fieldset` with a `legend`, so arrow keys work. Only the chosen scene has alt text exposed; the others are `aria-hidden`. The first scene is in the HTML, so the page reads whole without JavaScript.

## Design

- **Principle:** a page that is the same for everyone should be built once, and the one decision that depends on the visitor belongs in front of it.
- **Data:** none. No table, no migration, no query.
- **Flow, signed out:** request → `proxy.ts` lets `/` through → the prebuilt page. No [transaction] and no [network call] of ours.
- **Flow, signed in:** request → `proxy.ts` sees a session → redirect to `/studio`, where `requireWorkspace()` is the real check.
- **Invariants:** none is changed. Invariant 1 holds because the page reads no user data. The one fill goes through the app as any other (2, 3, 7 and 8).
- **Failure modes:**
  - The proxy can't tell that someone is signed in: they see the landing page, and "Studio" still works.
  - After signing in, the browser may still hold its copy of the page, so the logo can show it once. "Start free" then goes to `/studio`, because `proxy.ts` redirects signed-in people from `/sign-up`.
  - The database or Cloudinary is down: the page still works, because it uses neither.
- **Trade-offs:** the strongest rejected option is one page for everyone that streams an "Open studio" button. It keeps the check out of the proxy, but it makes a public page depend on the session, and the logo in the app would lead to marketing.

## Cost

Visitors spend nothing. The build spends one 16:9 fill on Ada's account: 1 of her 7 generations left this month, about 50 plan transformations and no image credits.

## Steps

- [x] 1. Make the fill in the studio as Ada, on Version 2 of the chat. Save the nine pictures with a throwaway script that is not committed. (check: open each file; the headphones match the photo, no headline word is cut, and the files have no metadata)
- [x] 2. `proxy.ts`: `/` is public and redirects to `/studio` when signed in; `/robots.txt` and `/sitemap.xml` are public. All three match exactly, not as prefixes. (check: status and target of `/`, `/robots.txt`, `/sitemap.xml`, `/pricing`, `/studio`, `/profile` and `/design-system`, signed out and signed in)
- [x] 3. `AppHeader` gets `visitor`. Add it to `/design-system`. (check: 1440 and 390 px; studio and pricing headers look the same as before)
- [x] 4. The hero, plans, closing and footer in `app/page.tsx`. (check: 1440 and 390 px; a changed number in `lib/plans.ts` reaches the page)
- [x] 5. The chain (`components/landing/scenes.tsx`) and the sizes. (check: mouse, touch and arrow keys; reduced motion; JavaScript off)
- [x] 6. `lib/site.ts`, `metadataBase`, the page's title and description, `app/opengraph-image.jpg` (1200×630, the photo beside the ad on cream) with its alt text, `app/robots.ts` and `app/sitemap.ts`. (check: the tags in the built HTML, and both files)
- [x] 7. Compare with the Page section at 1440 and 390 px, list the differences, fix them, and run every check below.

## Files

- Create: `components/landing/scenes.tsx`, `components/landing/sizes.tsx`, `components/landing/plan-strip.tsx`, `lib/site.ts`, `app/robots.ts`, `app/sitemap.ts`, `app/opengraph-image.jpg`, `app/opengraph-image.alt.txt`, `public/landing/*.webp`
- Change: `app/page.tsx`, `app/layout.tsx` (`metadataBase`), `proxy.ts`, `components/app-header.tsx`, the design system page

`lib/site.ts` holds the site's address: `https://` plus `VERCEL_PROJECT_PRODUCTION_URL` when Vercel sets it, otherwise `http://localhost:3000`. `robots.ts` allows `/` and disallows `/studio`, `/profile` and `/api/`. The sitemap lists `/` and `/pricing`.

## Acceptance criteria

- WHEN a signed-out visitor opens `/` THE APP SHALL show the landing page, without a redirect.
- WHEN a signed-in user opens `/` THE APP SHALL send them to `/studio`.
- WHEN a visitor picks a prompt THE APP SHALL show the image that prompt made.
- WHEN a visitor presses "Start free" THE APP SHALL open `/sign-up`.
- WHEN a search engine asks for `/robots.txt` or `/sitemap.xml` THE APP SHALL answer 200 with the file.
- WHEN a price or limit changes in `lib/plans.ts` THE APP SHALL show it on the page after the next build.
- THE APP SHALL keep every other page behind sign-in as it is today.

## Verification

- `npm run lint`, `npm run typecheck` and `npm run build`.
- **The principle:** the build lists `/` as static, and on a production build the page answers with an unreachable `DATABASE_URL`.
- The table of addresses from step 2, on the production build. Don't start it with `-H 127.0.0.1` (plan 10).
- 1440, 1024 and 390 px: no sideways scrolling, no layout shift when a scene changes, focus visible on every control.
- Text contrast of at least 4.5 to 1, on the mint card as well.
- Every link on the page, and the preview tags in the HTML.
- `npm run check:uploads` still passes, so the account's own images are still private.
- In the database: exactly one new succeeded `fill`, charged once.

## Risks and open questions

- **The pictures become public,** in a public repo, for good. They show an unbranded product and no person, and the user agreed.
- **One product only.** The page proves headphones. Add others when image credits allow.
- **Free has a shared cap of 50 images a day** (plan 14). On a busy day a new visitor could sign up and be told to come back tomorrow. Set `FREE_IMAGES_PER_DAY` before sending people here.
- **Before launch:** privacy and terms pages, and links to them in the footer.
- The fill could look wrong at the sides. If it does, try once more, then ask.

## Result

Shipped as planned. `/` is a static page with five parts, drawn from nine real AdMuse images and `lib/plans.ts`. Signed-in people go to `/studio` from `proxy.ts`, and search engines can read `/robots.txt` and `/sitemap.xml`.

Differences from the plan:
- From `lg` the chain's columns are 5 to 6 instead of equal, so the frame reaches the planned size. At 1024 px its heading takes three lines.
- On phones each plan's name and price share a row and the numbers sit under them. Side by side they wrapped badly.
- A scene fades in over the old one, which stays solid until then. In a plain crossfade the product dims halfway.
- The page has its own title, "AdMuse · One photo, many ads", and a canonical address. The plan gave no wording for the title.

Checked:
- `lint`, `typecheck`, `build`, `check:uploads` (all passed) and `audit:credits` (36 jobs, 0 mismatches).
- The principle: the build lists `/` as static, and on a production build with an unreachable `DATABASE_URL` it answers 200.
- Addresses on the production build. Signed out: `/`, `/pricing`, `/robots.txt` and `/sitemap.xml` 200, `/studio`, `/profile`, `/design-system` and `/robots.txt/x` 307 to `/sign-in`. Signed in: `/`, `/sign-in` and `/sign-up` go to `/studio`, `/design-system` is 404, the rest 200.
- 1440, 1024 and 390 px: no sideways scrolling. Changing a scene by mouse and arrow keys moved nothing (layout shift 0), and the focus ring shows with the Tab key.
- Contrast: 5.9 to 1 at the lowest (muted on cream), 15.5 on the mint card.
- Free's generations changed to 13 in `lib/plans.ts` reached both places on the page, then changed back.
- "Start free" opens `/sign-up` and Clerk's form loads, in a new signed-out browser profile, on the dev server and the production build. The first check looked only at the address and heading, and missed that the form never loads on `127.0.0.1` in dev. The preview tags are in the built HTML.
- The database: one new `fill`, succeeded, with one charge. Ada went from 7 left to 6.

Not tested: reduced motion and JavaScript off in a real browser. The reduced motion rule is in the built CSS, and the HTML holds the first scene and all the text. Touch was tried with a click at 390 px, not on a phone.

Spent: 1 generation (the 16:9 fill), no image credits.

One prompt that would have produced this in one pass: "Build a static landing page at `/` from the design system: hero, four real prompts as radio inputs that swap one stacked frame, three sizes, plans from `lib/plans.ts`, closing. Redirect signed-in people in `proxy.ts`, matching `/`, `/robots.txt` and `/sitemap.xml` exactly. Keep pictures as files in `public/landing/`. Add `lib/site.ts`, a preview image, robots and a sitemap."

## What we learned

When a page is the same for everyone, take the one visitor-dependent decision out of it. The page then needs no session and no database, and it stays up when they are down.

Look at the widths between the two in the design. 1440 and 390 px were both right while the frame was wrong at 1024.
