# 07 · Edit, Background and Remove

Status: done

**Request, word for word:** "Here is the report in which it states what has been done. Now I want you to make the edit background and remove pills. Work on the selected ad using the Cloudinary plugin. Every edit saves a new version linked to the one it came from, so the user can go back to any version and keep editing from there."

## Goal

A user selects an ad, presses Edit, Background or Remove, says what they want, and gets a new version of that ad. The old version is untouched. They can go back to any version and edit from there, which starts a new branch.

## Decisions

Your answers:
- **Engine:** Edit uses the image model. Background and Remove use Cloudinary's built-in effects (`gen_background_replace`, `gen_remove`), because they are made to change only their part of the picture and they bill to a separate quota that is almost unused.
- **Pills:** pressing one picks a mode, and nothing is made until the user sends, so a stray click can't spend a generation.
- **Thumbnails under the preview:** once an ad has edits, they show that ad's versions. Ads without edits keep showing their siblings.

Defaults I picked:
- **One new version per edit.** The data model sets the cost at 1.
- **The new version is selected when it finishes, but only if its source is still selected.** If the user has moved on, their choice stays.
- **The browser says which version it is editing.** The server checks it, and never guesses from the saved selection, which may be a click behind.
- **All three need text.** Background could run without a prompt, but the result would be a surprise.
- **Edit also sends the product photo** as a second reference image, so the label and shape don't drift over a chain of edits. If that makes an image cost more than 7 credits, I'll tell you and ask.
- **Retry** remakes the same edit from the same source.
- **Not charged.** As in plan 06, the cost is saved on the job and charging waits for billing.
- **Sample chats can't be edited,** because their images aren't in Cloudinary.
- **No schema change, no migration, no new dependency.** `action`, `sourceAssetId`, `parentId` and `rootId` already exist.

## Out of scope

Charging and limits, headlines, real crops per size, painting an area to remove, comparing versions side by side, deleting a version, and the scheduled sweeper.

## Context

- **Builds on:** plan 06 (jobs, polling, retry) and `docs/data-model.md`.
- **Code read:** `lib/data/generations.ts`, `lib/data/studio.ts`, `lib/jobs/run.ts`, `lib/cloudinary/`, `app/studio/`, `components/studio/`, `scripts/`.
- **Cloudinary docs read:** [generative remove](https://cloudinary.com/documentation/generative_remove), [generative background replace](https://cloudinary.com/documentation/generative_background_replace), [incoming transformations](https://cloudinary.com/documentation/eager_and_incoming_transformations), [transformation counts](https://cloudinary.com/documentation/transformation_counts), [Image Generation](https://cloudinary.com/documentation/image_generation_addon).
- **Plugin used for:** the account's usage and the transformation rules. The app itself calls Cloudinary through `lib/cloudinary/`, as before.

## Design

**Principle:** versions are an append-only tree. An edit adds a child and never changes its parent, so going back is only moving a pointer.

**Data.** No change to the tables. An edit's Asset has `kind = variation`, `parentId` = the version it was made from, and `rootId` = the parent's root. Going back sets `Chat.selectedAssetId`, which already works.

**Flow**
1. The action runs `requireUserId()`, then zod: text, submit id, mode, and a source id when the mode isn't Generate.
2. [transaction] Find the source: a finished ad, in this chat, owned by this user, stored in Cloudinary. Save the user message (with `action` and `sourceAssetId`), the reply, and one `queued` job with the key `<submitId>:0`.
3. The response returns. `after()` runs the job.
4. [transaction] Claim the job: `queued` to `running`.
5. [network] Start it once, never repeated:
   - **Edit:** `image_to_image`, as in plan 06, with the source ad as `[1]` and the product photo as `[2]`.
   - **Background, Remove:** one upload call whose file is the source's signed URL and whose `transformation` is the effect. Cloudinary applies it before storing, so the effect runs once and the result is saved straight to `generations/<id>` as `authenticated`. It is never public, unlike model results.
6. [network] `claimResult()` checks and tags the image.
7. [transaction] `running` to `succeeded`, insert the Asset with its parent and root, and move the selection only where it still equals the source.

**One table of actions.** `lib/actions/` maps each pill to its cost, its number of images, its engine and its prompt, as AGENTS.md already describes. The queue and the runner read it, so a new action is a new entry.

**User text inside an effect.** An effect is part of a transformation string, where `/`, `,`, `:`, `;`, `(`, `)` and `$` are commands. Raw text could add its own steps, including an overlay of another user's private image. So only letters, digits, spaces, hyphens and apostrophes are kept, and everything else becomes a space. The message still shows what the user typed. If nothing is left, the request is refused before anything is saved. For Remove, a leading "remove", "delete" or "erase" is dropped, because the effect expects the name of a thing.

**UI**
- **Pill row:** the yellow button, then Edit, Background, Remove, Resize, New chat. The yellow button's label and the field's hint follow the mode. A pressed pill uses the same pressed look as Resize. Pressing it again returns to Generate. All three are off until a finished ad is selected, and in sample chats.

| Mode | Field hint | Yellow button | Icon |
|---|---|---|---|
| Generate | Describe another ad… | Generate | `Sparkles` |
| Edit | Describe your next edit… | Make edit | `Pencil` |
| Background | Describe the new background… | Replace background | `ImageIcon` |
| Remove | What should go? For example, the cup | Remove it | `Eraser` |

- **What is being edited:** a small line above the field, such as "Editing Version 2", with the thumbnail.
- **After sending:** the mode stays on, so the next edit is one step. It goes back to Generate if no finished ad is selected.
- **In the chat:** the user's bubble shows the action and its source, such as "Background · from Version 2". The reply has one tile with the usual four states.
- **Preview:** a strip of versions, oldest first, labelled Original, Version 2, Version 3. Numbers follow the order in which versions finished. The selected version says which one it came from when that isn't the one before it. Unfinished edits stay in the chat and join the strip when done.
- **Preview's Edit button:** turns on Edit mode and moves focus to the field. On phones it closes the sheet first.
- **Phones:** the pill row scrolls sideways, as it does today, and so does the versions strip.
- **New chat page:** shows the same pills, off.
- Existing tokens and components only. No new tokens.

**When things fail**

| Case | Result |
|---|---|
| Source belongs to someone else, isn't finished or is in another chat | "That ad isn't available." Nothing is saved. |
| Cloudinary refuses the start | Failed with a plain reason and Try again. |
| The effect call times out or answers "still working" | Never sent again. Look for `generations/<id>` until the deadline, then complete or fail. |
| Server dies at any step | The open chat's status route settles it after the deadline, as in plan 06. |
| The same send arrives twice | The unique key returns the saved job. |
| Two edits from one source at once | Both are saved as branches. The first to finish is selected. The second doesn't take over, because its source is no longer selected. |
| Remove doesn't find the object | Cloudinary may return the ad unchanged. Step 1 finds out what it really does. If it can be detected reliably, the job fails with "We couldn't find that in the ad." If not, the version is saved as is and this is recorded as a known limit. |

**Invariants:** 1 (the source is looked up by user, chat and status), 3 (same keys), 4 (same compare and set), 5 (no network call in a transaction), 6 (edits insert and never update), 8 (same ids), 9 (the mode, the source and effect text are validated) and 10 (the effect call has its own timeout) all hold. Invariant 2 isn't exercised, because no credits move.

**Trade-offs**
- The strongest rejected option was the image model for all three. It handles looser wording and is one code path, but it redraws the whole ad each time and only two more images fit this month's free credits.
- Also rejected: delivering the effect as a URL. It is less work, but a later edit or size would run and bill the AI again (AGENTS.md, cost safety).

## Cost

Each edit is 1 AdMuse generation, not charged yet. At Cloudinary:

| Action | Quota | Cost each | Left now |
|---|---|---|---|
| Edit | Image Generation | about 7, to be measured with two references | 20 of 50 |
| Background | Plan credits | about 0.23 | 24.91 of 25 |
| Remove | Plan credits | about 0.05 | 24.91 of 25 |

**Test budget: 1 model image, up to 4 Background and up to 6 Remove runs.** That is about 7 image credits and 1.3 plan credits. I ask before going over.

## Steps

- [x] 1. Branch `feat/07-edits`. Extend `check:provider` with `--action=remove` and `--action=background`, and write `startEffect()` in `lib/cloudinary/effects.ts`. (check: one of each lands as `authenticated` at its fixed id, the unsigned URL is refused, the time and quota used are printed, and removing something that isn't there is recorded; **2 Remove, 1 Background**)
- [x] 2. `lib/actions/`: the action table, the edit prompt and the effect text cleaner. (check: the cleaner leaves no command characters from a list of hostile inputs; free)
- [x] 3. `lib/data/generations.ts`: jobs carry their action and cost, claiming returns the source and the product, completing sets parent and root and moves the selection only from the source, and retry keeps the action. `lib/data/studio.ts`: save an edit turn, and read versions and sources. (check: `check:jobs`, free)
- [x] 4. `lib/jobs/run.ts` starts the right engine. `startGeneration()` takes a list of reference images. `sendMessageAction` accepts the four modes. (check: `check:jobs`, with refused starts, free)
- [x] 5. UI: modes, hints, the "Editing" line, message labels, the versions strip and the preview's Edit button. Add the new states to `/design-system`. (check: screenshots at 1440 and 390 px)
- [x] 6. One real pass as Ada Tester, then the Verification section. (**1 Edit, 1 Background, 2 Remove**)
- [x] 7. Close out. Propose AGENTS.md and CLAUDE.md edits for your OK.

## Files

- **Create:** `lib/actions/index.ts`, `lib/actions/effect-text.ts`, `lib/cloudinary/effects.ts`, `components/studio/version-strip.tsx`
- **Change:** `lib/ad-prompt.ts`, `lib/cloudinary/generate.ts`, `lib/cloudinary/delivery.ts` (a signed URL for the original), `lib/data/generations.ts`, `lib/data/studio.ts`, `lib/data/types.ts`, `lib/jobs/run.ts`, `app/studio/actions.ts`, `app/design-system/_components/`, `components/studio/` (`chat-workspace`, `composer`, `message-bubble`, `new-chat-form`, `preview-panel`), `scripts/check-jobs.ts`, `scripts/check-provider.ts`
- **Reuse:** `claimResult`, `retryJob`, `settleJobs`, `useGenerationStatus`, `selectVariation`, `VariationTile`

In `chat-workspace.tsx`, the submit id is reused when the same text is sent again. It must also depend on the mode and the source, or repeating "make it warmer" on another version would be taken for a double send.

## Acceptance criteria

- WHEN a finished ad is selected and the user sends text in Edit, Background or Remove, THE APP SHALL make one new version from that ad and show it going from Waiting to Generating to Done or Failed.
- WHEN an edit finishes, THE APP SHALL store it as its own private image, linked to the version it came from, and leave that version unchanged.
- WHEN an edit finishes and its source is still selected, THE APP SHALL select the new version. Otherwise it SHALL leave the selection alone.
- WHEN the user picks an older version and edits it, THE APP SHALL make the new version from that older one, and keep every later version.
- WHEN a pill is pressed without sending, THE APP SHALL make nothing.
- WHEN a failed edit is retried, even twice at once, THE APP SHALL make one new job with the same action and source.
- WHEN the source isn't the caller's, isn't finished or isn't in that chat, THE APP SHALL save and start nothing.
- WHEN the text for Background or Remove contains transformation characters, THE APP SHALL send none of them to Cloudinary.

## Verification

- **Free, `check:jobs`:** the parent and root are right over a chain of three and over a branch; another user's source, another chat's source and an unfinished source are all refused with nothing saved; the same edit sent twice at once is one job; a retry keeps its action and source.
- **Proves the principle:** edit version 1 twice at once, finish both, and find two children of version 1, an unchanged version 1, and the first finisher selected. Then select another version while an edit runs, and confirm the selection stays.
- **Real pass:** Edit an ad, Remove something from the result, go back to the original, then change its Background. The strip shows four versions and the last one came from the original.
- **Cloudinary:** each result is `authenticated` with the user's tag, and its unsigned URL is refused.
- **Screens:** every mode, the strip, and a failed edit at 1440 and 390 px. Keyboard: pick a mode, send and choose a version.
- `lint`, `typecheck`, `build`, `check:db`, `check:uploads`, and `npx prisma migration status` still clean.

## Risks and open questions

- **Not tried yet:** saving an effect's result by uploading from a private image's signed URL. Cloudinary documents both halves, but step 1 proves them together on this account. If it fails, I run the effect as an eager transformation, then upload its result. That is still one AI run. If that fails too, I stop and ask.
- **Background replace is in beta.** In a busy ad it may treat props as foreground and keep them, or cut into the product. You judge the quality in step 1.
- **The effects' speed is unknown.** If one can take longer than the 120 second deadline, I ask before changing the limit.
- **Blurred results:** Cloudinary returns a blurred image when its content check objects, and the app can't tell.
- **Spending is still uncapped** until billing exists, and edits add a new way to spend. Keep sign-ups closed.

## Result

Built as planned on `feat/07-edits`. No migration and no new dependency.

- **Effects on a private image work.** One upload from the source's signed URL, with the effect as its `transformation`, stores a private result. It is never public. The fallback wasn't needed.
- **Measured, from claim to saved:**

| Action | Time | Cloudinary cost |
|---|---|---|
| Edit | 26 s | 8 image credits (one run) |
| Background | 13 to 15 s | about 0.23 plan credits |
| Remove | 7 to 9 s | about 0.05 plan credits |

- **Edit costs 8, not 7,** because the product photo goes along as a second reference. Whether to keep it is the user's call.
- **Spent:** 1 Edit, 2 Background and 3 Remove runs. Image credits went from 30 to 38 of 50.
- **Real pass as Ada Tester:** Edit made version 2 from the original. Remove made version 3 from version 2, and going back to the original while it ran kept the original selected. Background then made version 4 from the original. All are `authenticated` and tagged, with the right parent and root, and their unsigned URLs answer 404 and 401.
- **Failed edit:** an edit in a chat whose product photo is missing failed at no cost, with Try again.
- `check:jobs` (39 checks), `check:uploads` (21), `check:db` (26), lint, types and build pass. The API secret isn't in the browser bundle.

Differences from the plan:
- Remove always takes out every match. Without that, "the coffee beans" left one bean behind.
- Background's yellow button says "Replace it", and the button keeps one width, so the pills don't move when the mode changes.
- The chat's scroll position now clears the prompt bar on phones, which hid the newest tile.
- Cloudinary's error text can contain the source's signed URL, so URLs are stripped before logging.

Known limits:
- **Remove can't tell when it found nothing.** Cloudinary returns the ad unchanged and reports success, so the user gets an identical version. Detecting it means comparing pixels, which needs an image library in the app.
- Background may keep small props: one coffee bean stayed in the first test.

Not tested: an effect that times out with an unknown outcome, Cloudinary's content check blurring a result, and pressing Try again on a failed edit in the browser (`check:jobs` covers its logic).

## What we learned

- Versions that only ever get added make "go back" free: it moves one pointer, and no history is lost when the user branches.
- A finished background job should only change what the user sees if they are still where they were when it started. Comparing the selection with the job's source does that in one statement.
- Text that becomes part of a command needs an allow list, even when the command is an image URL.
