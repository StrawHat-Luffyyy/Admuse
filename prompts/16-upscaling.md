# 16 · Upscaling

Status: done

**Request:** "write plan 16 for upscaling"

## Context

Ads are made at 1024×1024. That is small for real use: a 4:5 download is 819×1024, and Instagram's own 4:5 size is 1080×1350. Upscaling is the last planned feature that isn't built. The database was designed for it in plan 04, so no migration is needed.

## Goal

On Pro and Team, a user presses Upscale under a finished ad and AI redraws it with up to 16 times the pixels. Their downloads are then large enough for print and big screens: 4096×4096, 3277×4096 or 3840×2160.

## Out of scope

- A choice of scale, or upscaling the product photo.
- Upscaling automatically, or several ads at once.
- Editing from the upscaled picture. Edits keep starting from the original ad.
- PNG downloads.

## Decisions

Answered by the user:

- **Pro and Team only**, because it belongs with HD downloads, which are already paid. Free sees what it does and a link to the plans.
- **1 generation per picture**, like every other AI action. It is refunded if it fails.
- **All three sizes.** 1:1 and 4:5 are cut from the same square ad, so one upscale covers both. 16:9 is its own picture, so it is a second upscale.
- **Up to 4 real upscales** for testing.

Defaults picked:

- **No new Clerk feature.** `hdDownload` in `lib/plans.ts` decides, so pricing and enforcement can't disagree. The pricing page says "HD downloads and upscaling".
- **The cost is shown before the press**, and only a press spends. Changing the size never does (the same rule as 16:9 in plan 09).
- **Download always gives the best picture there is.** There is no second download button. While an upscale runs, Download still gives the original.
- **Headlines stay free and editable** after an upscale, because they are drawn over the stored picture.
- **After a downgrade** the upscaled file is kept but not used, and downloads stop at 720 px. It comes back with the plan.

## Findings

| Finding | What the code must do |
|---|---|
| `e_upscale` always makes each side 4 times longer. There is no other factor | Shrink afterwards where a smaller result is wanted |
| Its input must be under 4.2 megapixels | Ads (1.0) and fills (1.9) fit |
| It costs 100 transformations for 0.25 to 4.2 megapixels, each time it runs (a fill costs 50) | Run it once and store the result |
| This Cloudinary account accepts images up to 25 megapixels and 10 MB | A square ad becomes 16.8 megapixels and fits. A fill would become 29.8, so it is shrunk first |
| A slow run can answer 420 or 423 | `store()` already treats both as "unknown", and the job then looks for its result |
| **Existing bug:** Pro and Team 16:9 downloads are 1600×900, not 1820×1024. `FULL = 1600` in `lib/data/studio.ts` is meant for the screen, but plan 11 also applied it to downloads | Separate the screen size from the download size. Upscaling needs this anyway |

Docs: [e_upscale](https://cloudinary.com/documentation/transformation_reference_e_effect_upscale.md), [transformation counts](https://cloudinary.com/documentation/transformation_counts.md), [upscaling](https://cloudinary.com/documentation/image_upscaling_and_downscaling.md). The docs don't say how it treats private images, how long it takes or which plans include it. Step 2 finds out before anything else is built.

Builds on plans 07 (effects), 09 (sizes, the fill), 11 (charging), 12 (late jobs).

## Design

**Principle:** store what is expensive, derive what is cheap (invariant 7). The AI runs once per picture, and every crop, headline and screen size is a signed URL over its stored result.

**Data:** no migration. These are already in the contract:

- `upscale` as an asset kind and as a job action.
- `generation_one_live_fill_or_upscale`, which allows one live or finished upscale per source picture.
- `generation_message_by_action`, which means an upscale has no message.

The new asset's `parentId` is the picture it came from, which is the ad or its fill. Its `rootId` is the ad's root. It stays hidden: it is never selected and is not a version.

**Flow**

1. `upscaleAction(chatId, variationId, ratio)` checks the session, then the input, then the hourly limit.
2. `queueUpscale()` refuses a plan without HD. It then finds the source: the ad for 1:1 and 4:5, or its finished fill for 16:9. [transaction] It inserts one `queued` job with the key `upscale:<sourceAssetId>`, or `retry:<failedId>` after a failure, and charges 1.
3. A repeat breaks the unique key or index, returns "already", and neither starts nor charges anything.
4. `after()` runs the existing `runJobs()`: claim [transaction], `runUpscale()` [network call], find the result [network call], complete [transaction].
5. The open chat polls, and refreshes when the status changes.

**Engine**, `runUpscale()` in `lib/cloudinary/effects.ts`, one upload through these steps:

1. Shrink to at most 1.5 megapixels, so 16 times that stays under 25. A square ad is untouched, and a fill becomes about 1632×918.
2. `e_upscale`.
3. Limit to 4096×4096, or 3840×2160 for a wide picture.
4. `q_auto:best`, like the other effects.

**Rendering:** for plans with HD, `renderAd()` crops and draws the headline at the picture's full size. The download is that, and the screen picture is the same thing with a final `c_limit` of 1600. Both share one crop, so `g_auto` can't choose a different cut for each. Without HD, both still stop at 720.

**Invariants**

- **1 Ownership:** the source, the job and the status are all looked up with `workspaceId`. A miss looks like not found.
- **2, 3 Credits and idempotency:** it uses the existing `queue()`, the unique key and the partial index.
- **4, 5, 8, 10:** it uses the existing claim, complete, fail and settle code and the fixed public id. The upscale is never sent twice.
- **6:** the ad and its fill don't change.
- **9:** zod checks `ratio` on the server, and the server chooses the source.

**Failure modes**

| What happens | Result |
|---|---|
| Cloudinary refuses | The job fails with a reason and is refunded. Try again appears |
| No answer in 100 s, or 420/423 | It looks for the result until 120 s, then completes or refunds |
| The server dies mid-run | The next visit, poll or daily sweep settles it (plan 12) |
| The chat is deleted meanwhile | `isBusy()` already blocks deletion while any job is open |
| The upscale works but a render of it fails | The preview shows its existing "couldn't be loaded" message |

**Trade-offs**

- **Stored asset, not a live URL.** `e_upscale` in the delivery URL needs no job, but every new headline or size would run and bill it again.
- **Upscale before cropping, not after.** Upscaling each size separately would give 4:5 slightly more pixels, but would charge twice for one picture.

**Look** (not in the original design)

A slim row above the preview's buttons, shown only when the picture is ready:

| State | Text | Button |
|---|---|---|
| Not upscaled | "1024 × 1024 px. AI can make it 4096 × 4096. Uses 1 generation, once." | Upscale (secondary) |
| Running | Spinner, "Upscaling. You can still download the original." | none |
| Failed | The reason | Try again |
| Done | "Upscaled to 4096 × 4096 px." | none |
| Free | "720 × 720 px. Pro can upscale it to 4096 × 4096." | See plans |

The numbers are those of the size on screen. Download stays the only yellow button. Sample ads don't show the row.

## Cost

- **For the user:** 1 generation per picture, so at most 2 per ad (square and 16:9).
- **For this plan:** up to 4 real upscales, about 0.4 of the 23 Cloudinary plan credits left. No image credits. Ask before going over.

## Steps

Branch `feat/16-upscaling` from `main`. Commit each step once its check passes.

- [x] 1. Copy this plan to `prompts/16-upscaling.md`, index it in `prompts/README.md`, and commit. (check: the index links to it)
- [x] 2. **Engine.** Let `store()` take several steps, add `runUpscale()`, and add `--action=upscale` to `check:provider`, with a square and a 1820×1024 test picture. (check: 2 real upscales. Record time, size in pixels and MB, format and cost. Look at both for damaged text or product edges. **Stop and ask** if one takes over 90 s, is over 10 MB, or looks worse than the original)
- [x] 3. **Queue.** Turn the body of `queueFill()` into one shared helper, and add `queueUpscale()` and `UPSCALE_COST`. Teach `claimJob()`, `completeJob()` and `lib/jobs/run.ts` about `upscale`, with the source's width as well as its height. (check: new cases in `check:jobs` and `check:credits`)
- [x] 4. **Rendering.** Separate the screen size from the download size in `renderAd()` and `getChat()`, which also fixes the 1600×900 downloads. (check: `check:render`, with new cases for a 1820×1024 download, a 4096 px source with a headline, and 720 px without HD)
- [x] 5. **Studio data and polling.** Give a ready `SizeView` its pixel size and its upscale state. Turn the `fills/[jobId]` route into `jobs/[jobId]`, which answers for both kinds, and poll both in `useGenerationStatus`. (check: `typecheck`, and a 404 for another workspace's job)
- [x] 6. **Action and UI.** Add `upscaleAction`, a new `components/studio/upscale-row.tsx`, the row in `PreviewPanel` with its `--controls` heights adjusted, the pricing line, and every state on `/design-system`. (check: 1440 and 390 px screenshots)
- [x] 7. **End to end** in the studio with 1 real upscale (see Verification).
- [x] 8. **Close out.** Fill in Result, correct `docs/data-model.md`, `CLAUDE.md` and the handoff, and propose the `AGENTS.md` lines. Ask before saving those.

## Files

- **Create:** `prompts/16-upscaling.md`, `components/studio/upscale-row.tsx`.
- **Move:** `app/studio/[chatId]/fills/[jobId]/route.ts` to `app/studio/[chatId]/jobs/[jobId]/route.ts`.
- **Change:**
  - Server: `lib/actions/index.ts`, `lib/cloudinary/{effects,render}.ts`, `lib/data/{generations,studio,types}.ts`, `lib/jobs/run.ts`, `app/studio/actions.ts`, `app/studio/[chatId]/page.tsx`.
  - UI: `components/studio/{preview-panel,chat-workspace}.tsx`, `components/studio/use-generation-status.ts`, `app/pricing/page.tsx`, `app/design-system/_components/variation-demo.tsx`.
  - Checks: `scripts/check-{provider,jobs,credits,render}.ts`.
- **Reuse:** `queue()`, `store()`, `claimResult()`, `settleDue()`, `allowanceOf()`, `refusal()`, `tooFast()`, `frameOf()`, and the wording and states of `ExtendFrame`.

## Acceptance criteria

- WHEN a Pro or Team user presses Upscale on a finished ad, THE APP SHALL make one job, charge 1 generation and say that it is working.
- WHEN the upscale finishes, THE APP SHALL download that ad at 4096×4096 (1:1) and 3277×4096 (4:5), with its current headline.
- WHEN a 16:9 picture is upscaled, THE APP SHALL download it at 3840×2160.
- WHEN Upscale is requested several times for one picture, THE APP SHALL make one job and charge once.
- WHEN an upscale fails, THE APP SHALL refund it, show a reason and offer Try again.
- WHEN a Free user looks at an ad, THE APP SHALL show the way to the plans. If they call the action anyway, THE APP SHALL refuse it and charge nothing.
- WHEN an ad is upscaled, THE APP SHALL NOT add a version, a message or a change of selection.
- WHEN a Pro or Team user downloads a 16:9 ad that isn't upscaled, THE APP SHALL give the full 1820×1024.

## Verification

- `lint`, `typecheck`, `build`, `check:db`, `check:render`, `check:jobs`, `check:credits`, `check:limits`, `check:sweep` and `audit:credits` pass, and `npx prisma migration status` is clean. Run `check:delete` and `check:uploads` once each, because they use many of Cloudinary's hourly calls.
- **Proof of the principle**, in `check:jobs` and `check:credits`:
  - Three upscales of one ad requested at once make one job and one charge.
  - Asking again after it finishes makes none.
  - A failed one is refunded and can be tried again once.
  - The ad and its fill can each be upscaled.
  - Free, another workspace, and a 16:9 that doesn't exist yet are all refused with no charge.
- **Browser**, 1440 and 390 px, as Ada on Pro ("Pay with test card"):
  1. Double click Upscale on a square ad. The usage pill drops by 1.
  2. Reload while it runs, and download the original meanwhile.
  3. When it finishes, change the headline and download 1:1 and 4:5. Compare the files with the screen, and check their pixel sizes.
  4. As a Free account, see the plans link and a 720 px download.
- **Cloudinary:** the result is `authenticated` and tagged, and its unsigned URL is refused.

## Risks and open questions

- **Quality is unproven.** AI upscaling can bend small label text. Step 2 checks this before anything else is built.
- **Speed is unknown.** A job gets 120 s. If upscales come close to that, the limit needs a decision.
- **First view may be slow**, because Cloudinary draws a headline on a 16.8 megapixel picture. The preview already keeps the last picture until the new one loads.
- **The 4:5 crop could move slightly** after an upscale, because `g_auto` looks at a new picture. Step 7 compares them.
- **Cost at launch:** a Pro user who spends all 200 generations on upscales uses about 20 Cloudinary credits. The Cloudinary Free plan has 25 a month for everyone, so it needs a paid plan before launch. Background already costs more than twice as much.

## Result

Built on `feat/16-upscaling`. No migration and no new dependency.

- **It works on private images.** One upload through `e_upscale` stores a private JPG, and its unsigned URLs answer 404 and 401.
- **Measured:** 6 s at Cloudinary, 10 to 12 s from press to finished in the studio. Each run cost about 100 transformations.

| Picture | From | To | Stored file |
|---|---|---|---|
| Square ad | 1024×1024 | 4096×4096 | 2.2 MB |
| 16:9 fill | 1820×1024 | 3840×2160 | 1.3 MB |

- **Quality:** the smallest label text on a jar stayed correct and got sharper. Some blurred city lights in the background gained slightly harder edges.
- **Real pass as Ada on Pro:** a double click made one request and one charge (196 to 195). A reload while it ran picked it up, and Download kept giving the original. The 16:9 picture then took its own upscale (195 to 194). No version or message was added.
- **The 4:5 crop didn't move.** Before and after differ by 2 out of 255 on average.
- **Fixed on the way:** Pro and Team 16:9 downloads are 1820×1024 again, not 1600×900.
- **Spent:** 4 of the 4 real upscales, and no image credits.
- **Checks:** `check:jobs` (74), `check:credits` (53), `check:render` (49), `check:db` (30), `check:limits` (25), `check:sweep` (20), `check:uploads` (23), `check:billing`, lint, types, build and `audit:credits` (38 jobs, 0 mismatches) pass. For `check:delete`, see the known limits.

Differences from the plan:

- **The row for plans without HD says "A paid plan can upscale it"**, not "Pro can", because an unpaid team needs Team.
- **Two extra files.** `lib/upscale.ts` holds the target size, so the text and the engine can't disagree. `components/studio/use-start.ts` holds the press, wait and error code that Extend and Upscale share.
- **The picture in the preview is a little smaller on desktop**, so that Download stays in view under the new row.

Known limits:

- **`check:delete` can fail on timing.** One race expects "missing" when a chat is deleted while a prompt is being sent, and once got "no-photo". The outcome was safe: the delete won and nothing was saved. A second run passed (36). This plan didn't change that code.
- **Don't run the database checks all at once.** Five together used up the connections, and `check:credits` failed with timeouts. It passes by itself.

Not tested: an upscale that times out with an unknown outcome, pressing Try again on a failed one in the browser (`check:jobs` covers its logic), and a team.

The prompt that would have produced this in one pass: "Add Upscale for Pro and Team, 1 generation per picture, stored once like the 16:9 fill. One upscale serves 1:1 and 4:5, and 16:9 gets its own at 3840×2160."

## What we learned

- A second paid feature was mostly configuration, because the first one was built as a pattern: one job per picture, a unique index, a stored result. What was new was only the effect and the row that offers it.
- Test the risky part first and cheaply. Two real images answered whether it works, how fast it is and how good it looks, before any screen was built.
- One number used for two purposes is a bug waiting. The screen limit had also been limiting paid downloads, and nobody noticed until something needed them to differ.
