# 06 · Generate real ads

Status: done

**Request, word for word:** "Generate real ads with Cloudinary image generation using the Cloudinary plugin. Which model we can use, that also you can configure. Whenever the user sends a prompt in a new chat or in one they already have, make two variations from that chat's product photo. Save each one as its own private image in Cloudinary, and show each one in the chat as it goes from waiting to generating to done or failed, with a way to retry the failed ones."

## Context

Sending a prompt today saves the message and replies "Image generation isn't connected yet". The photo upload (plan 05), the `Generation` table (plan 04) and the four tile states (plan 02) already exist. This plan connects them: each prompt makes two real ads.

## Decisions

Your answers:
- **Model:** GPT Image 2.6 Flare, `gpt-image-2.6-flare-edit`. It is the default in code. An optional `IMAGE_MODEL` variable switches it, checked against a short list of allowed edit models.
- **AdMuse credits:** not charged until the billing plan. "Credit refunded" comes off failed tiles, because it would be untrue.
- **Edit button:** off for now, and the server refuses edit requests too.

Defaults I picked:
- **Output:** square, 1K, JPEG, one image per request. Square matches the tiles and crops to the other sizes later.
- **Prompt:** the user's text, plus fixed instructions: keep the product's shape, label and colors exactly; add no extra text or logos unless asked. Each slot gets its own composition hint (close hero shot, wider scene) so the two differ. The full text is saved in `Generation.prompt`.
- **Give up after 120 seconds.** The usual time for this model is unknown until the first real image.
- **First finished ad is selected** if the chat has no selection, so the preview fills itself.
- **Sample chats can't generate,** because their photo isn't in Cloudinary. The user is told to start a chat with their own photo, and nothing is saved.
- **No schema change and no new dependency.**

## Out of scope

Credits and plan limits, editing an ad, real crops and downloads per size, deleting images, and a scheduled sweeper.

## Design

**Principle:** the database row is the job. Any process can finish it safely, because every status change only succeeds from the expected previous status.

**Flow**
1. The action runs `requireUserId()`, then zod, then the ownership check.
2. [transaction] Save the user message, the assistant message and two `queued` Generation rows. Keys are `<submitId>:<slot>`. A new chat uses its upload id as the submit id.
3. The response returns and the tiles show Waiting. The rest runs in `after()`, both jobs in parallel.
4. [transaction] Claim: `queued` to `running`. Zero rows means another process has it, so stop.
5. [network] Look up the product photo's `asset_id`, then start `image_to_image` with `async: true` and the public id `generations/<generationId>`. Sent once, never repeated.
6. [transaction] Save `providerTaskId`.
7. [network] Check the task every 2 s until it completes, fails or reaches the deadline.
8. [network] Make it private: rename from `upload` to `authenticated`, then set the `user:<userId>` tag. Read back the size and format.
9. [transaction] `running` to `succeeded`, insert the `variation` Asset, and select it if nothing is selected.

**Showing progress:** while a reply has unfinished tiles, the browser asks a small route for that message's statuses every 2 s. When one changes it calls `router.refresh()`, so the server stays the only source of what's on screen. It stops when all are finished.

**Retry:** a new row with the same message, slot and prompt, and the key `retry:<failedJobId>`. A double click hits the unique key and makes one job. Only a failed job owned by the caller can be retried, and only that tile is remade.

**When things fail**

| Case | Result |
|---|---|
| Start refused (4xx, quota used up) | Failed, with a short plain reason. Cloudinary's raw error goes to the server log only. |
| Start times out, outcome unknown | Never sent again. Look for `generations/<id>` until the deadline, then complete or fail. |
| Server dies at any step | The row stays unfinished. After the deadline, the status route settles it: complete it if the image exists, otherwise fail it with Try again. |
| Server dies between rename and save | Settling looks for the private copy first, then the public one. |
| Worker and status route finish together | Only one status change succeeds. |
| Generate sent twice | The unique key returns the existing jobs. |
| Image stored as temporary | Counts as failed. |

**Invariants touched:** 1, 3, 4, 5, 6, 8, 9 and 10 all hold as described above. Invariant 2 isn't exercised, because no credits move.

**Trade-offs**
- `after()` is best effort. A durable queue (Workflow SDK) would survive crashes, but adds a dependency. Deadline settling covers the gap when someone opens the chat.
- Cloudinary stores results as public first, so each image is public for a moment at an unguessable address before the rename. An image that arrives after the deadline would stay public until the later sweeper handles it.

## Cost

Two Cloudinary images per prompt, one per retry. **Test budget: 4 real images** (one in the script, two from one prompt, one from a retry). The account has 48 of 50 free credits left. If the first image shows that four would use more than 30 credits, I stop and ask.

## Steps

- [x] 1. Branch `feat/06-generate`. Save this plan as `prompts/06-generate.md` and index it.
- [x] 2. `lib/cloudinary/`: allowed models and default; `startGeneration`, `checkGeneration`, `findResult`, `makePrivate`, each with zod and a timeout. `delivery.ts` also accepts `generations/` ids.
- [x] 3. `npm run setup:cloudinary`: create or fix one signed preset for results (no overwrite), so another project's default preset can't affect them.
- [x] 4. `npm run check:provider`: asks first, makes one image from a test product photo, prints status values, seconds and credits used, proves the unsigned URL is refused and the signed one opens, then deletes its files. (check: passes; **1 image**)
- [x] 5. `lib/data/generations.ts`: claim, save task id, complete, fail, retry, status and overdue reads, all filtered by `userId`. `lib/data/studio.ts`: save jobs with the messages, and replace the "isn't connected" reply.
- [x] 6. `lib/jobs/run.ts`: run and settle. `npm run check:jobs` proves the races on the database without starting any generation.
- [x] 7. `app/studio/actions.ts`: start jobs in `after()`, retry by job id, refuse edits. `maxDuration = 150` on both studio pages. Add the status route.
- [x] 8. UI: polling hook, per-tile retry (also on the large preview), submit id, Edit off, and corrected copy ("up to 4 variations", "Starts as soon as generation is connected", "Credit refunded", "20 to 40 seconds" if measured differently).
- [x] 9. Verify, close out, and propose AGENTS.md and CLAUDE.md edits for your OK.

## Files

- **Create:** `lib/cloudinary/generate.ts`, `lib/cloudinary/image-models.ts`, `lib/data/generations.ts`, `lib/jobs/run.ts`, `app/studio/[chatId]/messages/[messageId]/route.ts`, `components/studio/use-generation-status.ts`, `scripts/setup-cloudinary.ts`, `scripts/check-provider.ts`, `scripts/check-jobs.ts`
- **Change:** `lib/cloudinary/delivery.ts`, `lib/data/studio.ts`, `app/studio/actions.ts`, both studio `page.tsx` files, `chat-workspace.tsx`, `new-chat-form.tsx`, `preview-panel.tsx`, `variation-tile.tsx`, `package.json`, `.env.example`
- **Reuse:** `withTimeout` and `credentials` (`client.ts`), `signedImageUrl`, `findUpload`'s lookup pattern, `isUniqueViolation`, and `variationsFor`, which already shows the newest attempt per slot.
- `.env` isn't touched, since the model has a default in code.

## Acceptance criteria

- WHEN a user sends a prompt in a new or existing chat with their own photo, THE APP SHALL show two tiles that go Waiting, Generating, then Done or Failed without a reload.
- WHEN an ad finishes, THE APP SHALL store it as its own `authenticated` image and show it only through a signed URL.
- WHEN a failed tile's Try again is pressed, even twice, THE APP SHALL start exactly one new job for that tile.
- WHEN the server stops mid-job, THE APP SHALL finish or fail that job once its deadline has passed and the chat is open.
- WHEN the chat, message or job belongs to someone else, THE APP SHALL respond as if it doesn't exist and start nothing.

## Verification

- **No cost, `check:jobs`:** two claims at once, one wins; two retries at once, one row; the same submit twice, two jobs in total; complete against fail, one wins; an overdue job is failed; another user can't read, retry or finish a job. It removes its own rows.
- **Failure, no cost:** a request Cloudinary refuses must end as Failed with a plain reason. Restart the dev server mid-job using an already queued row, and confirm it settles.
- **Real run as Ada Tester:** a new chat with an uploaded photo makes two ads. Retry the refused job for the last image. The existing-chat path is checked up to the saved jobs, using refused starts.
- **Cloudinary:** each result is `authenticated` with the user's tag, and no copy remains under `upload`.
- **Screens:** all four states at 1440 and 390 px, keyboard access to Try again, and reload during generation.
- `lint`, `typecheck`, `build`, `check:db`, `check:uploads`, and no API secret in the browser bundle.

## Risks

- Cloudinary's docs show only the `pending` status. The connector also names processing, completed and failed. Unknown statuses count as still running until the deadline, and step 4 records the real ones.
- A private photo as the model's input hasn't been tried with `asset_id`. If Cloudinary refuses it, the fallback is a signed URL to the photo.
- No per-user limit exists until billing. Keep sign-ups closed until then.
- Cloudinary doesn't say whether failed images are billed. The script's usage numbers may show it.

## Result

Built as planned on `feat/06-generate`.

- **Model measured:** `gpt-image-2.6-flare-edit` takes 18 to 19 seconds and uses 7 Cloudinary credits per 1024 px image, so one prompt costs 14.
- **Spent:** 4 real images, 28 credits. The account went from 2 to an expected 30 of 50 free credits this month.
- **Real run as Ada Tester:** a new chat made two ads, across a page reload. Both are `authenticated` with the user's tag; their unsigned URLs answer 404 (`upload`) and 401 (`authenticated`).
- **Retry:** pressing Enter twice on Try again made one new job and one image, in the same tile.
- **Abandoned jobs:** two jobs that were queued but never run failed after 132 seconds in an open chat, with a reason and Try again. This stood in for the planned dev server restart, because the server on port 3000 was already running and wasn't this session's to stop.
- **Refused starts:** a second prompt in an existing chat whose photo was missing saved two jobs, and both failed within 3 seconds at no cost.
- **Sample chats:** refused with a message, the typed prompt stays, and nothing is saved.
- `check:provider` (9 checks) and `check:jobs` (21 checks) pass, as do `check:db`, `check:uploads`, lint, types and build. The API secret isn't in the browser bundle.

Differences from the plan:
- The composer in a chat now keeps its text when a send fails. The submit id needs that: sending the same text again reuses the id.
- On phones, replies with two ads use two wider tiles, because Try again wrapped in the narrow ones.

Not tested: a start that times out with an unknown outcome, Cloudinary's monthly quota running out, a task that Cloudinary itself reports as failed, and the other models in the list.

## What we learned

- A job that lives in a database row, with a result at a fixed address, can be finished by anyone. The background worker is then only the fast path, not the only one.
- Deriving the retry's key from the failed job makes a double click harmless without any help from the browser.
- Polling for a status and refreshing the server's render keeps one source of truth, so there is no second copy of the chat in the browser to merge.
