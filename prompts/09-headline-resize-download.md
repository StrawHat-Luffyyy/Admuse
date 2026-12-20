# 09 · Headline, resize and download

Status: done

**Request:** Add a headline, resize, and download to the preview using the Cloudinary plugin. Draw the headline on the image with a text overlay instead of saving a new file. Make 4:5 a smart crop, and make 16:9 a generative fill that runs once and is reused after that. Give downloads a readable file name.

## Context

Resize only changes the frame on screen today, and every size downloads the same uncropped image under a random name. Headlines don't exist. After this, a user can put a headline on the selected ad, see it at 1:1, 4:5 and 16:9, and download exactly what the preview shows as `morning-light-mug-ad-2-version-3-4x5.jpg`.

The database is ready: `Asset.headline` (80 characters), the `fill` asset kind and job action, and a unique index allowing one live or finished fill per image. **No migration and no new dependency.**

The `cloudinary-*` skills aren't installed, so this used the Cloudinary connector, its docs, and renders of Cloudinary's public demo image.

**Out of scope:** charging and limits, HD or upscaled downloads, choosing headline position, color or font, headlines on chat thumbnails.

## Decisions

Answered by the user:
- 16:9 runs **after a button press** that states the cost. The size toggle also moves with arrow keys, so browsing must never spend.
- **One headline style**, centered near the top.
- **Space Grotesk Bold.** The user agreed to upload the font, but no upload is needed (see Findings).
- A new version **keeps the headline** of the version it was made from.
- **Up to 3 real fills** for testing.

Defaults picked:
- Downloads are JPG at `q_auto:best`, at the ad's own resolution and never enlarged: 1024×1024, 819×1024, about 1820×1024.
- The headline is white with a soft shadow, and is saved with a button, not per keystroke, because each new URL is a new Cloudinary transformation.
- Chat and version thumbnails stay without the headline, because edits start from the clean image.
- Sample chats keep today's behavior, with a readable name. Headline and Extend are off there.
- Phones use the same panel inside the existing sheet.

## Findings from real renders

| Finding | What the code must do |
|---|---|
| `Space Grotesk` is refused, but `Space%20Grotesk@google_74_700_center` works. The weight must be a number | Use the `@google` form |
| It draws boxes for Cyrillic, Japanese and Hindi. Built-in `Montserrat_…_bold` drew Cyrillic and Japanese | Use Montserrat when a headline has non-Latin letters |
| An emoji returns 400, so the whole image breaks | Refuse characters outside an allow list, with a plain message |
| `$(name)` is read as a variable and returns 400. The SDK passes it through | Encode the text ourselves: letters once, symbols twice (`$` is `%2524`) |
| A word too wide for its line is cut or vanishes, with no error | Size the text to its longest word, and refuse words over 24 characters |
| `fl_attachment:name` sets the file name and adds `.jpg` | Names use only `a-z`, `0-9` and `-` |

From the docs: `c_fill,g_auto` needs no add-on. A fill costs about 50 transformations each time its URL runs, so its result is stored.

## Design

**Principle:** derive what is cheap, store what is expensive (invariant 7).

| Size | How | Stored? | Cost |
|---|---|---|---|
| 1:1 | The ad itself | No | 0 |
| 4:5 | `ar_4:5,c_fill,g_auto` | No, signed URL | 0 |
| 16:9 | `ar_16:9,b_gen_fill,c_pad` | Yes, a `fill` Asset under the ad | 1, once |
| Headline | `l_text` over any of the above, after the crop | Only its text | 0 |

**Fill flow**
1. `fillAction` checks session, input and ownership. [transaction] Insert one `queued` job with no message and no prompt. Its key is `fill:<assetId>`, or `retry:<failedId>` after a failure.
2. A repeat breaks the unique key or index (23505), returns "already" and starts nothing.
3. `after()` claims the job [transaction], uploads the ad through the fill [network call], then saves the result [transaction].
4. Finishing a fill never changes `Chat.selectedAssetId` and never adds a version.
5. The open chat polls a small status route, which also settles a job whose server died.

**Invariants touched**
- 1: every new query filters by `workspaceId`, and a miss looks like not found.
- 3, 4, 5, 8, 10: the fill uses the existing claim, complete, fail and settle code, and is never started twice.
- 6: only `headline` changes in place.
- 9: zod plus the headline allow list, on the server.
- 2: cost 1 is recorded but not charged, like every job until billing.

**If something fails**
- Refused start: the job fails with a reason and the panel offers Try again.
- Timeout or a dead server: the result is looked for until 120 s, then the job fails. Nothing is paid twice.
- A headline render fails: the preview shows a short message instead of a broken image.

**Trade-off:** 16:9 as a plain signed URL would need no job, but every headline change or download would run and bill the AI again, and could return a different picture.

## Steps

Branch `feat/09-headline-resize-download` from `main`. Commit each step once its check passes.

- [x] 1. Copy this plan to `prompts/09-headline-resize-download.md`, set it to `approved`, and index it.
- [x] 2. **Headline rules**, `lib/headline.ts`, shared by browser and server: tidy spaces, 80 characters, 24 per word, and an allow list of letters, digits and common punctuation. Accept only scripts that render in step 3.
- [x] 3. **Rendering**, `lib/cloudinary/render.ts`: the frame for each size, font choice and size, text encoding, the file name, and signed preview and download URLs built on `credentials()` and the options in `delivery.ts`. Prove it with the new free script `npm run check:render`, which uploads a tiny private image, then deletes it.
- [x] 4. **Fill engine:** move the upload and error handling in `effects.ts` into a shared helper, and add `runFill()`. Add `--action=fill` to `check:provider`. (check: 1 real fill, look at it and note time and cost)
- [x] 5. **Queue:** `queueFill()` and `fillStatus()` in `lib/data/generations.ts`. Let `insertJob` and `claimJob` accept a job with no message or prompt. `completeJob` saves a fill as kind `fill` without touching the selection, and copies the headline to a new variation. (check: `check:jobs`)
- [x] 6. **Studio data:** `saveHeadline()`, and replace `downloads` with `headline` and one view per size: ready (image, download URL, file name), missing, queued, running or failed.
- [x] 7. **Actions and status:** `saveHeadlineAction`, `fillAction`, and `app/studio/[chatId]/fills/[jobId]/route.ts`, which answers in the same shape as the message route so `useGenerationStatus` can poll both.
- [x] 8. **UI:**
  - Add a Headline button that opens a field with Save and Remove.
  - Show the real image for each size.
  - Give 16:9 its missing state (the square ad in a wide frame with "Extend to 16:9" and "Uses 1 generation"), plus its extending and failed states.
  - Four buttons don't fit the 490 px panel, so Edit, Headline and Resize share a row and Download sits full width below. This differs from the design.
- [x] 9. Update `/design-system`, `docs/data-model.md` (headlines carry over) and the stale lines in `CLAUDE.md`. Fill in Result, propose `AGENTS.md` lines and ask before saving them, then rewrite the handoff, which still lists pull requests 9 and 10 as open.

## Files

- **Create:** `lib/headline.ts`, `lib/cloudinary/render.ts`, `scripts/check-render.ts`, `components/studio/headline-form.tsx`, the fills route, `prompts/09-…md`.
- **Change:** `lib/cloudinary/effects.ts`, `lib/actions/index.ts` (fill cost), `lib/jobs/run.ts`, `lib/data/{generations,studio,types}.ts`, `app/studio/actions.ts`, `app/studio/[chatId]/page.tsx`, `app/studio/page.tsx`, `components/studio/{chat-workspace,preview-panel}.tsx`, `components/studio/use-generation-status.ts`, `scripts/{check-jobs,check-provider}.ts`, `package.json`.
- **Reuse:** `claimResult`, `resultPublicId`, `ownerOf`, `withTimeout`, `isUniqueViolation`, `settleJobs`, `AspectToggle`, `Input`, `ImageTile`.

## Verification

- `lint`, `typecheck`, `build`, `check:db`, `check:uploads`, and `npx prisma migration status` clean.
- `check:render`:
  - Each size has the right pixel dimensions.
  - Headlines with `$(price)`, `50% off, a/b`, accents, Cyrillic, Japanese, 80 characters and a 24-letter word all open. Look at these, because a cut word gives no error.
  - Emoji are refused.
  - The download header has the expected file name.
  - A URL with a changed headline or size, or no signature, is refused.
- `check:jobs`, new cases:
  - **The proof of the principle:** three fills requested at once make one job, and asking again after it finishes makes none.
  - A failed fill can be tried again once per failure.
  - Another workspace can't fill, poll or set a headline.
  - A finished fill changes neither the selection nor the versions.
  - A new version keeps the headline, and changing it leaves the old version alone.
- Browser as Ada Tester, at 1440 and 390 px: save a headline, switch sizes, extend once, reload, confirm 16:9 opens with no new job, change the headline on 16:9, and download all three sizes. Compare the files with the preview.

**Budget:** up to 3 real fills, roughly 50 transformations each, from plan credits. No image credits.

## Risks

- The fill is untested on this account: its speed, its exact size, and whether a slow one answers "pending". Step 4 settles this before any UI is built.
- A product high in the frame can sit behind the headline. That comes with the single style.
- White text on a pale photo relies on the shadow. If it reads badly on a real ad, I'll show you options.
- Fills add one more action that nothing limits until billing exists.

## Result

Built on `feat/09-headline-resize-download`. No migration and no new dependency.

- **The fill works.** Measured at 6 and 7 s, exactly 16:9 (1820x1024 from a 1024 square), stored private. The product stayed untouched.
- **One fill per ad.** A real double click made one job, and 16:9 opened after a reload without a new one.
- **Downloads** are 1024x1024, 819x1024 and 1820x1024 JPGs, named like `soft-light-perfume-campaign-ad-1-16x9.jpg`.
- **Spent:** 2 of the 3 real fills, and no image credits.
- **Checks:** `check:render` (39, new), `check:jobs` (64), `check:db` (28), `check:uploads` (23), lint, types and build pass. The API secret isn't in the browser bundle.

Differences from the plan:
- **Fonts.** Built-in Montserrat cut a Cyrillic headline to "М…" without an error, because it draws those letters with a fallback font but measures with its own. Cyrillic now uses `Montserrat@google`, and Chinese and Japanese use the built-in WenQuanYi Zen Hei. Noto Sans SC is over Cloudinary's 10 MB font limit. Other alphabets are refused with a message.
- **The `@` in a font name must be `%40`.** A raw `@` works on public images, but a private image's signature is refused with a 401.
- **The preview shrinks while its controls are open** on desktop. At full size, the headline scrolled out of view while it was being typed.
- **Tested as Nia Newcomer, not Ada,** because the browser was signed in as her. Her test chat used sample photos stored in Cloudinary, and it and its images were deleted.

Known limits:
- The headline covers a product that sits high in the frame, and it is likelier at 16:9.
- Headlines don't show on thumbnails.

Not tested: a fill that times out with an unknown outcome, Try again on a failed fill in the browser (`check:jobs` covers its logic), a real AI edit keeping its headline (also covered there), and clicking Download in the browser (the files and their names were checked over HTTP).

## What we learned

- Store what is expensive and derive what is cheap. The fill is one stored picture, so any number of headlines can be drawn over it for free.
- A unique index makes "once" true. Three requests at the same moment still make one job, without any locking code.
- A successful response isn't proof that a picture is right. The cut-off headline returned 200, and only looking at it showed the problem.
