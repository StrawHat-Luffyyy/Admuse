# 05 · Product photo uploads

Status: done

## Context

The studio lets you pick a product photo, but the photo never leaves the browser and every new chat shows a sample perfume bottle. This plan makes the upload real and private, so the later ad generation plan has a trusted photo to work from.

**Request, word for word:** "Connect Cloudinary using the Cloudinary plugin and make the product photo upload work. Upload straight from the browser to a private place in the user's folder that our server picks and signs. When they press Generate, check in Cloudinary that the file really is this user's image before saving the chat with it, show photos only through signed URLs, and add a script at Approves, Unassign, and other user requests are refused."

I read the last part as: add a script that **proves unsigned and other users' requests are refused** (`npm run check:uploads`, already named in AGENTS.md).

## Decisions

- **Account:** the existing Cloudinary account (your choice). Its keys are already in `.env` and work, so `.env` is not touched. Everything from this plan goes under `admuse/`.
- **Privacy:** every photo has the type `authenticated`, so the original and all resized versions need a signature. We don't rely on the account's strict transformations setting (your choice).
- **Where it shows:** under the first prompt (your choice), plus the chat list thumbnail.
- **Upload starts when a photo is picked,** so Generate is quick and errors show early. The cost is that abandoned photos stay in Cloudinary; a later cleanup plan can find them, because they have no Asset row.
- **The browser only holds an upload id (a UUID).** The server rebuilds the full path from the signed-in user's id, so a request can't even name another user's file.
- **New dependency:** `cloudinary` 2.12.0, pinned, server only, for signing. Approving this plan approves it.
- **No schema change.** The photo is the chat's `product` Asset, as in `docs/data-model.md`.

## Out of scope

Generating ads, credits, downloads, deleting photos, cleaning up abandoned uploads, rate limits.

## Design

**Principle:** the browser carries the bytes, but the server chooses the destination and trusts only what Cloudinary reports.

1. Photo picked. `signUploadAction()`: `requireUserId()`, then the server makes a UUID and signs these fields:
   - `public_id = admuse/users/<userId>/products/<uploadId>` and the matching `asset_folder`
   - `type = authenticated`, `overwrite = false`, `allowed_formats = jpg,png,webp`
   - `tags = user:<userId>`, `timestamp`
2. [network] The browser posts the file and those fields straight to Cloudinary.
3. Generate sends the prompt and upload id. Both are checked with zod.
4. [network, 10 s timeout] The server looks the file up with the Admin API. It must be an `authenticated` image at this user's path, carry this user's tag, be JPG, PNG or WebP, and be 10 MB or less.
5. [transaction] User, Chat, product Asset (size and format from Cloudinary, not the browser) and the two messages.
6. Pages build signed, resized URLs on the server.

**Invariants touched:** 1 ownership (path comes from the session), 5 no transaction across a network call (lookup finishes first), 6 pixels never change (`overwrite = false`), 8 server-chosen ids, 9 validation (form and Cloudinary's reply), 10 timeouts.

**When things fail**

| Case | Result |
|---|---|
| Upload fails or stalls | Error on the photo card with Try again. Generate stays off. |
| File missing, or not this user's | Same message for both: "We couldn't find that photo. Add it again." Nothing is saved. |
| Cloudinary is down at Generate | "Couldn't check your photo. Try again." The prompt and photo are kept. |
| Generate sent twice | `Asset.publicId` is unique. The repeat (23505) returns the chat already made. |
| File posted as raw or video (that part isn't signed) | The image lookup doesn't find it, so it's refused. |
| Signature reused within its hour | Cloudinary keeps the first file. |

**Trade-offs**
- A signed URL doesn't expire. Anyone given the link can open that photo until it's deleted. Expiring links need Cloudinary's paid token feature.
- Signed images skip Next's image optimizer, which would otherwise keep its own copy of private photos. Cloudinary does the resizing.

## Steps

- [x] 1. Branch `feat/05-uploads`. Save this plan as `prompts/05-uploads.md` in the template's format and index it.
- [x] 2. Install `cloudinary`. Add `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY` and `CLOUDINARY_API_SECRET` to `.env.example` (names only).
- [x] 3. `lib/cloudinary/`: `client.ts` (config and our own timeout), `uploads.ts` (`signUpload`, `findUpload`), `delivery.ts` (`signedImageUrl`). Marked server only in a way that still lets the script import them.
- [x] 4. `scripts/check-uploads.ts` and `npm run check:uploads`. Run it before any UI work.
- [x] 5. `lib/data/studio.ts`: `createChat` takes the checked photo and saves the Asset; `imageOf` signs `admuse/` ids and still throws on unknown ones. Seeded sample chats keep working.
- [x] 6. `app/studio/actions.ts`: add `signUploadAction`; `createChatAction` checks the photo, then saves.
- [x] 7. UI: uploading, ready and failed states in `product-upload.tsx` and `new-chat-form.tsx` (replacing a photo cancels the old upload); the photo under the first prompt in `chat-workspace.tsx`; signed images unoptimized in `image-tile.tsx`. Keep the typed prompt when Generate fails, since React clears the form.
- [x] 8. Verify, close out the plan, and propose AGENTS.md and CLAUDE.md edits for your OK. One corrects the line that says strict transformations are on.

## What `check:uploads` proves

It runs against the real account with two made-up users and tiny generated images, then deletes exactly the files it created.

- **Upload refused:** no signature; a signature more than an hour old; signed fields changed afterwards (another user's folder, public type, overwrite on); a GIF.
- **Viewing refused:** original without a signature; resized without a signature; the same path as a public image; one size's signature used on another size.
- **Other user refused:** user B looking up user A's upload id finds nothing, the same as an id that doesn't exist.
- **Still works:** A's signed upload, A's lookup and A's signed URL. A second upload to the same id leaves the first image unchanged.

## Verification

- `npm run check:uploads`, `check:db`, `lint`, `typecheck` and `build`.
- Browser as Ada Tester at 1440 and 390 px: upload, Generate, photo in the chat and list, reload, replace a photo, wrong file type, failed upload.
- The saved Asset row matches Cloudinary's size and format. Sending Generate twice makes one chat.
- `createChatAction` with another user's upload id saves nothing.
- The page source and browser bundle don't contain the API secret.
- One-off: another project's unsigned preset can't create a file that passes our lookup.

**Cost:** 0 AI generations, and a handful of small uploads and resizes. Ada's account gains a few test chats.

## Risks

- An unsigned preset from another project lets anyone who knows its name upload public files to this account. It shouldn't affect AdMuse photos, but consider removing it if nothing uses it.
- The Free plan caps images at 10 MB and 25 megapixels. A larger photo is refused by Cloudinary, and the card says so.
- The Cloudinary skills that AGENTS.md lists aren't installed here. I used the Cloudinary connector and the official docs instead.

## Result

Built as planned on `feat/05-uploads`.

- `npm run check:uploads` passes: 21 checks in about 17 seconds. It removes its own files.
- Two sends at once with the same photo made one chat and one product Asset, with Cloudinary's size and format.
- In the browser as Ada Tester: failed upload and Try again, replace during an upload, a GIF, a file over 10 MB, a text file named `.png`, Generate and reload. The new-chat form and a chat were checked at 1440 and 390 px.
- Submitting another user's real upload id through the form showed "We couldn't find that photo. Add it again.", kept the prompt and saved nothing.
- Another project's unsigned preset could write a public file at the same path, but the lookup refused it. It isn't allowed to set the type to `authenticated`.
- With a wrong API key the lookup throws instead of returning "not found", so an outage gets its own message. The message itself wasn't seen in the browser.
- The API secret isn't in the browser bundle, and the page had no unsigned Cloudinary URLs.
- Not tested: a photo over 25 megapixels, and calling the server actions directly while signed out. Both actions start with `requireUserId()`.

One choice changed while building: image URLs use Cloudinary's standard 8-character signature. The SDK's longer one (`long_url_signature`) got a 401 from this account.

## What we learned

- Prove that the allowed case works, not only that the forbidden ones fail. Every refusal passed while the app's own signed URLs were also being refused.
- An upload's signature doesn't cover the resource type, because that is in the URL. Asking Cloudinary for an `authenticated` image at the expected path closes the gap.
- A browser that holds only an id, with the path rebuilt from the session, can't name another user's file.
