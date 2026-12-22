# 20 · Ad ideas and the 9:16 size

Status: done

<!-- review → approved → done, or dropped. Only the user approves. -->

**Request:** "Write the plan", after the user was offered "a plan for the ad ideas and the 9:16 size".

## Context

Two gaps stand out in the finished studio. A new user faces an empty "Describe your ad…" box and has 10 free generations to learn with. And the studio makes 1:1, 4:5 and 16:9, but not 9:16, the full-screen phone format of Stories, Reels and TikTok.

## Goal

A new user can press an idea, see a full brief in the prompt box, change it and send it. Anyone can extend a finished ad to 9:16 for 1 generation, put a headline on it and download it.

## Out of scope

- Ideas written by AI for the uploaded product, ideas for edits, and saving your own ideas.
- 9:16 video, choosing where the headline goes, and downloading all sizes at once.
- Showing the cost on the Generate button, renaming chats, saved products and the brand kit. These are later plans.

## Decisions

Answered by the user:

- **A Free 9:16 is 540×960.** The usual 720 px limit would give 405×720, which is below what Instagram Story ads (500 px wide) and TikTok ads (540×960) ask for. 540×960 has exactly as many pixels as Free's 720×720 square.
- **The prompt box grows,** up to 4 lines, in every chat. Enter sends and Shift+Enter adds a line.

Defaults picked:

- **9:16 is on every plan and costs 1 generation, once per ad,** like 16:9. Only a button press spends.
- **16:9 and 9:16 are separate pictures.** One ad can have both, for 2 generations.
- **The 9:16 headline starts 15% from the top,** not 7%. Instagram asks ads to keep about 14% of the top clear, because the profile icon covers it.
- **Ideas are fixed text in the code.** They are free, instant and can be reviewed. They describe the scene and the light only: `lib/ad-prompt.ts` already sets the camera angle, and words on the ad belong in the headline.
- **An idea never erases the user's own words.** It fills an empty box or replaces another unchanged idea.
- **The landing page shows 9:16 too,** made from the same headphones ad as the other sizes.

## Findings

| Finding | What it means |
|---|---|
| `generation_one_live_fill_or_upscale` allows one live `fill` per ad | An ad with a 16:9 can't get a 9:16 today. This needs a migration |
| Cloudinary documents `ar_9:16,b_gen_fill,c_pad` for portrait, but only with a set height | Setting the width instead should give 1024×1820. Step 2 proves it before anything is built on it |
| A fill counts as 50 transformations, whatever its size | The same cost as 16:9, about 0.05 plan credits and no image credits |
| `upscaledSize()` gives 4096 px to anything that isn't wider than it is tall | A 9:16 would become 2304×4096. It should be 2160×3840, so the rule needs a change |
| Browsers send a new line in a form as two characters (`\r\n`) | A 500-character prompt with new lines would be refused, so the server turns them into `\n` before it counts |
| Only 4 image credits are left this month, and one prompt costs 14 | The ideas can't be tried with real ads until the credits reset |

Sources: [generative fill](https://cloudinary.com/documentation/generative_fill.md), [transformation counts](https://cloudinary.com/documentation/transformation_counts.md), [Instagram Story ads](https://www.facebook.com/business/ads-guide/update/image/instagram-story), [TikTok in-feed ads](https://ads.tiktok.com/help/article/tiktok-auction-in-feed-ads). TikTok gives no margins in numbers.

Builds on plans 02 (studio), 09 (sizes and the fill), 11 (charging), 14 (limits), 15 (landing page) and 16 (upscaling).

## Design

**Principle:** store what is expensive, derive what is cheap (invariant 7), and let the database keep "once" true.

**Data.** Migration `tall_fill`. No column is added and no row changes.

- `fill_tall` joins the `AssetKind` and `GenerationAction` enums, whose generated checks change with them.
- `generation_one_live_fill_or_upscale` and `generation_message_by_action` list `fill_tall` beside `fill` and `upscale`.

`fill` keeps meaning 16:9, so existing rows stay right.

**One map for both sizes,** in `lib/aspect.ts`: `FILLS = { "16:9": "fill", "9:16": "fill_tall" }`. Everything that asks "is this 16:9?" today reads the map instead: `queueFill()`, `queueUpscale()`, `sizesOf()` and the preview.

**Flow of a 9:16**

1. `fillAction(chatId, variationId, ratio)` checks the session, then the input (zod allows only the two fill sizes), then the hourly limit.
2. `queueFill()` finds the ad by workspace, inserts one `fill_tall` job with the key `fill_tall:<adId>` and charges 1. [transaction] A repeat answers "already".
3. After the response, `runJobs()` claims the job [transaction]. `runFill()` pads the ad to 9:16 at its own width [network call]. The result is found [network call] and saved under the ad [transaction].
4. The chat polls the existing `jobs/[jobId]` route. `useGenerationStatus()` already reads every size.
5. Headline, screen size and download are signed URLs from `renderAd()`.

**Sizes**

| | Made | Free | Pro and Team | Upscaled |
|---|---|---|---|---|
| 9:16 | 1024×1820 | 540×960 | 1024×1820 | 2160×3840 |

`STANDARD_SIZE` in `lib/plans.ts` becomes `standardSize(ratio)`: 960 for 9:16 and 720 for the rest.

**Studio, 9:16**

- The size toggle has four pills: 1:1, 4:5, 16:9, 9:16. They fit in one row at 390 px.
- `ExtendFrame` takes the ratio. For 9:16 the square ad sits in the middle of a tall frame, with "AI paints more of the scene above and below. Uses 1 generation, once." and the button "Extend to 9:16".
- The tall picture is limited by the window's height on desktop, like 4:5, and by width on phones, so Download stays close.
- An error from one size must not show on the other, so the frame's React key includes the ratio.

**Studio, ideas**

Under the photo upload in a new chat: the line "Need an idea?" and six pills. Pills wrap on desktop and scroll sideways on phones, like the action row. Pressing one fills the box and marks the pill as pressed. On desktop the cursor moves to the box; on phones it doesn't, because the keyboard would cover the page. Once the box holds the user's own words, the pills are disabled and the line says "Clear the box to use an idea."

Texts for `lib/ad-ideas.ts`, **for the user to review**:

| Pill | Brief |
|---|---|
| Morning light | On a pale marble counter in soft morning light, with long shadows and a calm, fresh mood. |
| Studio color | On a plain backdrop in one bold color that suits the product, with crisp studio light and a clean shadow. |
| Outdoors | Outdoors on natural stone in warm afternoon sun, with green leaves softly blurred behind it. |
| Evening glow | On a dark wooden table at night, lit by one warm lamp, with a rich and quiet mood. |
| In hand | Held in one hand in front of a bright, softly blurred home, natural and relaxed. |
| Gift | Beside a simple gift box with a ribbon, on a light table in warm, soft light. |

**Prompt box.** A new `components/ui/textarea.tsx` takes over the pill `Input`'s look, with attach on the left and send on the right. It uses `field-sizing: content`, from 1 to 4 lines, then scrolls. A browser without `field-sizing` keeps one line that scrolls. `rounded-xl` (24 px) looks the same as today at one line. Enter calls `requestSubmit()` with the send button, only when sending is allowed and never while an input method (for example Japanese) is composing. New lines become spaces in the chat's title.

**Landing page.** A fourth picture at the same height as the others on desktop, and narrower than the screen on phones. New text: "Add a headline and pick a size. 1:1 and 4:5 are free. For 16:9 and 9:16, AI paints more of the scene, which uses 1 generation each." `/pricing` says "1:1, 4:5, 16:9 and 9:16 sizes".

**Invariants**

- **1 Ownership:** the ad, the job and its status are looked up with `workspaceId`, through the existing functions.
- **2, 3 Credits and idempotency:** the existing `queue()`, unique key and partial index, which now covers `fill_tall`.
- **4, 5, 8, 10:** the claim, complete, fail and settle code doesn't change. A fill is never sent twice.
- **6, 7:** the ad's pixels don't change, and the fill is stored once.
- **9:** the server checks the ratio, and picks the source and the size itself.

**Failure modes**

| What happens | Result |
|---|---|
| Cloudinary refuses the fill | The job fails with a reason and is refunded. Try again appears |
| No answer, or the server dies | The next poll, visit or daily sweep completes or refunds it (plan 12) |
| Two presses, or two tabs | One job and one charge |
| 16:9 and 9:16 asked for at once | Two jobs, one each, both charged |
| The migration is applied before the new code runs | The old code never writes `fill_tall`, so nothing breaks |

**Trade-offs**

- **A new action, not a `ratio` column.** A column would suit many sizes, but every query, key and index would need it. With two sizes, the action name already carries the difference through the queue, the ledger and the checks.
- **Extended, not cropped.** Cutting 9:16 from the square would be free, but only 576 of its 1024 px would stay, and most products would be cut off.
- **The ad stays in the middle.** Instagram also asks to keep the bottom 35% clear. Moving the ad up would leave no room for the headline.

## Cost

- **For the user:** ideas are free. A 9:16 costs 1 generation per ad, and its upscale 1 more.
- **For this plan:** up to 3 real fills and 1 real upscale, about 0.25 plan credits. No image credits. Ask before going over.

## Steps

Branch `feat/20-ideas-and-9x16` from `main`. Commit each step once its check passes.

- [x] 1. **Migration.** Change the contract, emit it, plan `tall_fill`, read `migration.ts` and `ops.json`, then apply it. Add cases to `prisma/check-constraints.ts`. (check: it only replaces the checks and the index and touches no rows, `migration status` is clean, `check:db` passes. **Stop and ask** if it wants to drop or rewrite anything else)
- [x] 2. **Engine.** Give `runFill()` the ratio, and add `--action=fill_tall` to `check:provider`. (check: 1 real fill is 9:16 and about 1024×1820, stored private. Look at it for seams, a repeated product or a changed label. **Stop and ask** if it looks worse than the 16:9 ones)
- [x] 3. **Queue.** `FILLS`, `fill_tall` in `EXTRAS`, `queueFill()` and `queueUpscale()` by ratio, and `lib/jobs/run.ts`. (check: `check:jobs` runs its fill cases for both sizes, plus the proof below)
- [x] 4. **Rendering.** The ratio, the headline's place, `standardSize()` and `upscaledSize()`. (check: `check:render` with 9:16 at Free, full and upscaled size, and every test headline. Look at the saved pictures)
- [x] 5. **Studio.** `fillAction`, `sizesOf()`, the toggle, `ExtendFrame`, the preview and `/design-system`. Import `AspectRatio` in the toggle from `lib/aspect.ts` instead of defining it twice. (check: screenshots at 1440 and 390 px)
- [x] 6. **Prompt box.** `Textarea`, `Composer`, new lines on the server and in the title, `/design-system`. (check: Enter, Shift+Enter, a 500-character prompt with new lines, a disabled send, both widths)
- [x] 7. **Ideas.** `lib/ad-ideas.ts` and the pills. (check: mouse, keyboard and touch; own words are never replaced; both widths)
- [x] 8. **End to end** in the studio on the headphones ad, with 1 real fill and 1 real upscale. Save its 9:16 with the headline "Hear every detail" as `public/landing/size-9x16.webp`, then update the landing and pricing pages. (check: see Verification)
- [x] 9. **Close out.** Result, `docs/data-model.md`, `CLAUDE.md`, the handoff (its lines on pull request #22 are out of date too) and proposed `AGENTS.md` lines. Ask before saving those.

## Files

- **Create:** `lib/ad-ideas.ts`, `components/ui/textarea.tsx`, `components/studio/ad-ideas.tsx`, `public/landing/size-9x16.webp`, `migrations/app/<time>_tall_fill/`.
- **Change, data and server:** `prisma/contract.prisma` and what it emits, `lib/{aspect,plans,upscale}.ts`, `lib/actions/index.ts`, `lib/cloudinary/{effects,render}.ts`, `lib/data/{generations,studio,types}.ts`, `lib/jobs/run.ts`, `app/studio/actions.ts`.
- **Change, UI:** `components/ui/aspect-toggle.tsx`, `components/studio/{composer,new-chat-form,extend-frame,preview-panel,chat-workspace}.tsx`, `components/landing/sizes.tsx`, `app/{page,pricing/page}.tsx`, `app/design-system/_components/{states,variation-demo}.tsx`.
- **Change, checks:** `prisma/check-constraints.ts`, `scripts/check-{jobs,render,provider}.ts`.
- **Reuse:** `queueExtra()`, `store()`, `useStart()`, `UpscaleRow`, `Button`, `refusal()`, `tooFast()`.

## Acceptance criteria

- WHEN a user presses an idea and the box is empty or holds an unchanged idea, THE APP SHALL put the full brief in the box and send nothing.
- WHEN the box holds the user's own words, THE APP SHALL NOT let an idea replace them.
- WHEN a prompt is longer than one line, THE APP SHALL grow the box up to 4 lines and then scroll.
- WHEN a user presses Enter, THE APP SHALL send if sending is allowed. WHEN they press Shift+Enter, it SHALL add a line.
- WHEN a user picks 9:16, THE APP SHALL show the cost and spend nothing until Extend is pressed.
- WHEN a user presses Extend to 9:16, THE APP SHALL make one job and charge 1 generation, also when the ad already has a 16:9.
- WHEN a 9:16 is finished, THE APP SHALL download it as a JPG at 540×960 on Free, 1024×1820 on Pro and Team, and 2160×3840 once upscaled.
- WHEN a 9:16 has a headline, THE APP SHALL start it at least 14% from the top.
- WHEN a 9:16 fails, THE APP SHALL refund it, show a reason and offer Try again.

## Verification

- `lint`, `typecheck`, `build`, `check:db`, `check:jobs`, `check:credits`, `check:limits`, `check:render`, `check:sweep` and `audit:credits` pass, and `npx prisma migration status` is clean. Run the database checks two at a time at most, and never `check:jobs` beside `check:sweep`. Run `check:delete` once, to prove that a chat with a 9:16 is deleted whole.
- **Proof of the principle,** in `check:jobs`: three 16:9 and three 9:16 requests for one ad, all at once, make exactly two jobs and two charges. Asking again after they finish makes none. Another workspace is refused both.
- **Browser,** 1440 and 390 px, signed in as Ada on Pro:
  1. In a new chat, press two ideas in turn, change the second, and see the pills switch off. Don't send.
  2. On the headphones ad, look at 9:16. The usage pill doesn't move.
  3. Double click Extend to 9:16. The usage pill drops by 1.
  4. Reload while it runs, then add a headline, upscale and download.
  5. Look at 16:9, 4:5 and 1:1 again. They are unchanged.
- **Pages:** `/`, `/pricing` and `/design-system` at both widths.

## Risks and open questions

- **The ideas' results are untested.** Trying one costs 14 image credits and 4 are left. Try each once after the credits reset, ideally as Free, and rewrite any that disappoint. This doesn't block the merge, because every idea is an ordinary prompt.
- **"In hand" is the riskiest idea,** because image models can get hands and the size of a product wrong. Remove it if the test looks bad.
- **AI may paint a second product or a visible seam** above or below. Step 2 looks at one, which isn't many.
- **A Story ad's button can cover the bottom of the product,** as explained under Trade-offs.
- **1024×1820 is a little under 1080×1920.** It is above both platforms' minimum, and Pro can upscale it.

## Result

Built on `feat/20-ideas-and-9x16`. One migration, `tall_fill`, which replaced three checks and one index and touched no rows. No new dependency.

- **9:16 works.** One fill took 6 s at Cloudinary and came out private at 1024×1820. Both real ones were looked at: no seam, no second product, and the product unchanged.
- **Real pass as Ada on Pro:** looking at 9:16 cost nothing. A double click on Extend charged once (194 to 193), and a reload while it ran picked it up. The upscale then took 193 to 192. Downloads were 2160×3840, and 3840×2160, 4096×4096 and 3277×4096 for the other sizes, which didn't change.
- **The proof:** three 16:9 and three 9:16 requests at once made two jobs and two charges. Asking again made none, and another workspace was refused both.
- **Ideas:** checked with mouse, keyboard and a scripted click at phone size. The user's own words are never replaced.
- **The prompt box** grows to four lines and then scrolls. The server takes 500 characters over 50 lines and refuses 501.
- **Spent:** 2 of the 3 real fills and the 1 real upscale. No image credits.
- **Checks:** `check:jobs` (89), `check:render` (69), `check:credits` (53), `check:delete` (40), `check:db` (34), `check:sweep` (34), `check:limits` (25), `audit:credits` (40 jobs, 0 mismatches), lint, types and build pass, and `migration status` is clean.

Differences from the plan:

- **A bug from before this plan is fixed.** A prompt sent while its chat was being deleted could say "This sample chat has no photo of yours". It now says the chat isn't available. Nothing was ever saved or charged. This was the timing failure in `check:delete` that plan 16 lists. It showed in 5 of 60 tries before the fix and in none of 60 after.
- **`check:delete` now extends a chat to 9:16,** because it had no chat with a fill to delete.
- **The 9:16 preview is narrower than planned,** at most 14rem on phones, so that Download stays on the screen.

Known limits:

- With both Headline and Resize open in a 900 px high window, the 9:16 preview scrolls a little.
- `check:render` stopped once on a dropped connection while `check:delete` was running. It passed by itself.

Not tested: the six ideas with real ads (see Risks), 9:16 on a real phone, a 9:16 that fails in the browser (`check:jobs` covers its refund and retry), and a team.

The prompt that would have produced this in one pass: "Add 9:16 as a second stored fill with its own action, 1 generation, a headline at least 14% from the top, and its own upscale. Add six ready-made briefs that fill an empty prompt box, and let the box grow to four lines."

## What we learned

- The database already allowed one job per picture and action. Giving 9:16 its own action name, instead of adding a ratio column, meant that rule, the charge, the refund and the retry all worked for it unchanged.
- A check that fails now and then is telling you something. This one had been written off as timing, and it was a real wrong message. Repeating only the race, before and after the fix, proved it in seconds.
- Two reads in one transaction can see different data. Between "the chat exists" and "here is its photo", someone else can delete both.
