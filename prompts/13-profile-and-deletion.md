# 13 · Profile, delete chat, delete account

Status: done

<!-- review → approved → done, or dropped. Only the user approves. -->

**Request:** "Build the profile page from the attached design with the user's details from Clerk, their plan, this month's usage, when it resets, links to the Clerk's account and subscription screens. Add delete chat, delete account. Deleting an account removes the user's personal image, data, and Clerk account in an order where a failed step can simply be tried again, with Clerk last. Chats they wrote in a team stay with the team, and a team's only admin can delete their account."

## Context

AdMuse has no page for a person's details, plan and usage, and nothing can be deleted. This plan adds `/profile` from `prompt-assets/admuse-profile.png`, deletion of a chat, and deletion of an account. Account deletion runs in an order where any failed step is fixed by pressing the button again, with Clerk last.

**Order with plan 12.** The user chose to start before plan 12 was merged, in a separate worktree (`../muse-profile`). The branch is cut from plan 12's first step, which holds `overdueIn()`. Merge `main` in once plan 12 lands.

## Decisions

Yours:
- Chats written in a team stay with the team. A team's only admin can delete their account.
- **Paid team left without an admin:** stop the renewal. The team keeps the plan until the paid period ends.
- **Team whose only member is the person leaving:** delete the team too (images, chats, Clerk team). The confirmation names it.
- **Deleting a team chat:** whoever sent its first prompt, or a team admin. In Personal, the owner.
- **Confirming:** type DELETE, then Clerk's identity check (`strict`, within 10 minutes). Clerk's types mark the check as public beta.

Defaults:
- Plan and usage are those of the **open workspace**, like the header pill, with the team's name shown. The details and account deletion are always about the person.
- The design's "∞ remaining" becomes the real number left, plus "Resets on 1 January". No plan is unlimited.
- "Next billing date" comes from Clerk. A canceled plan says "Ends on", and Free has no date and links to `/pricing`. If Clerk can't answer, the date is left out and the page still works.
- The large picture is the person's Clerk photo. Without one, a mint tile with the logo. No stock face.
- Delete account isn't in the design, so it is a quiet row under Account.
- Deleting a chat never gives credits back (already in `docs/data-model.md`).
- No schema change, no new dependency.

Out of scope: a Clerk webhook (so deleting a user in Clerk's dashboard still leaves our data), a general "delete team" button, exporting data, the bell.

## Design

**Principle:** delete what can only be found through something else before deleting that something else. Rows name the images, and the Clerk account is what lets the person press the button again.

### Delete a chat: `deleteChat()`

1. Find the chat in the open workspace and check who may delete it. Not yours and not found look the same.
2. Settle its overdue jobs, then refuse if it is **busy** (below): "An ad is still being made. Try again in a few minutes."
3. [network] Delete its images.
4. [transaction] Lock the chat row `FOR UPDATE`, which blocks new jobs because their foreign key needs that row. Check again that it isn't busy and has no job that wasn't in step 3's list. Delete the chat. Messages, assets and jobs cascade, and ledger rows stay.

If step 3 fails the chat is still listed, so the user tries again. This reverses the order in `docs/data-model.md` (rows first), because a crash after the rows are gone would lose the only list of images. Update that section.

**Busy** means a queued or running job, or a job that failed at its deadline less than 10 minutes ago. Cloudinary may still deliver that last picture, and plan 12's sweep would not recognize it once its row is gone (found by the other session). The 10 minutes is an assumption: normal jobs take 20 to 40 s.

### Delete an account: `deleteAccount()` in `lib/account/delete.ts`

| # | Step | If it fails, trying again |
|---|---|---|
| 0 | Session, typed DELETE, identity check. Read the person's teams from Clerk. Refuse if Personal, or a team to be deleted, is busy | Nothing has changed |
| 1 | [network] Teams with other members but no other admin: cancel at period end. Pro, and the plan of teams to be deleted: end now | Skips items already canceled |
| 2 | Each team with no other member, checked again just before: images, then row, then Clerk team | Team is still in Clerk's list, so it is found again |
| 3 | [network] Personal images | Already deleted counts as done |
| 4 | [transaction] Lock the `Workspace` row, check busy again, delete it. Everything cascades | No row counts as done |
| 5 | [network] Delete the Clerk user, **last** | "Not found" counts as done |

- Steps run one after another and stop at the first failure. The message says what is true, such as "Your images and chats are gone, but your account isn't closed yet. Try again."
- Billing goes first, so nobody is charged for an account that is half gone.
- The workspace is built from the session's `userId`, never the open team, so this can't wipe a shared team by mistake.
- Team prompts keep their `senderId` and show "Former member" (already in `lib/senders.ts`).
- A session token outlives its user by up to a minute, so another tab could still save something. `after()` repeats steps 3 and 4 once, 70 s later. If the server dies first, that leftover stays.

### Deleting images: `lib/cloudinary/delete.ts`

- By id, 100 per call: the chat's or workspace's asset ids, plus `generations/<id>` of **every** job, failed ones included, as both `upload` and `authenticated`, because a fresh result is public and untagged until claimed. Sample ids are skipped.
- For a workspace also by its tag (`ownerOf()`), page by page, for uploads that never became a chat. Cloudinary's docs don't say whether a tag delete covers `authenticated` files, so the check must prove it. If it doesn't, delete by the `admuse/users/<id>/` prefix.
- `invalidate: true`, and every call through `withTimeout()`.

### Page

`/profile`, behind `requireWorkspace()`, with `AppHeader`, streamed in Suspense like `/pricing`. `proxy.ts` already protects it.

- **Left:** `CornerFrame` with the photo, "ADMUSE / CREATIVE PROFILE" and the mark; then a framed menu: Profile (yellow), Plan & Billing, Account Settings, Sign Out, and a barcode.
- **Right:** "My Profile" with glow streak, arc and vertical barcode; photo, name, email, "Member since"; Edit Profile. Then the plan card (pill, billing date, yellow Manage Plan), the usage card (used, left, reset date) and the Account card (email, password with Change, connected accounts), then Delete account.
- **Links to Clerk:** `openUserProfile()`, with `__experimental_startPath` for billing and security (confirm both paths in the browser). Manage Plan reuses `ManageButton` from `components/pricing/plan-buttons.tsx`. A member who isn't an admin sees "Ask an admin".
- **Phone:** one column in the order details, plan, usage, account, menu. The large picture is hidden, because the small one repeats it.
- **Getting there:** a "Profile" link in the sidebar above the account row, and the same in the drawer.
- **Delete chat:** a trash button on each chat row, always visible on touch, with a confirmation window. Deleting the open chat goes to `/studio`.
- **New primitives:** `Dialog` (native `<dialog>`, like `Sheet`) and a `danger` button, both added to `/design-system`.

### Invariants

- **1:** every read and delete filters by `workspaceId`. Team deletion uses only ids Clerk lists for this user.
- **2:** no credits move. A chat's ledger rows stay, so the audit still adds up.
- **4, 5:** nothing with a live job is deleted, and no transaction spans a network call.
- **6:** images are still never edited, only deleted with their chat.
- **10:** every call has a timeout, and every one is safe to repeat.

## Steps

- [x] 1. Save the plan in `prompts/`, branch, recheck what plan 12 landed.
- [x] 2. `lib/cloudinary/delete.ts`. (check: private, public and never-used pictures go, another workspace's stay, a second run is fine)
- [x] 3. `deleteChat()`, action, dialog, trash button. (check: permissions, busy, race with a new prompt, ledger unchanged)
- [x] 4. `deleteAccount()` and its action. (check: fail after every step, run again, and it finishes)
- [x] 5. `/profile`, compared with the design at 1440 and 390 px.
- [x] 6. Full verification, docs, close out.

## Files

- **Create:** `app/profile/page.tsx`, `app/profile/actions.ts`, `components/profile/*`, `components/ui/dialog.tsx`, `lib/account/delete.ts`, `lib/account/profile.ts` (Clerk user and billing date), `lib/data/deletion.ts`, `lib/cloudinary/delete.ts`, `scripts/check-delete.ts`.
- **Change:** `app/studio/actions.ts`, `lib/data/studio.ts` and `types.ts` (`canDelete` on each chat), `components/studio/chat-list.tsx`, `chat-sidebar.tsx`, `chats-drawer.tsx`, `app/studio/layout.tsx`, `components/ui/button.tsx`, `/design-system`, `lib/limits.ts` (export `resetsOn`), `next.config.ts` (allow `img.clerk.com`), `package.json`, `docs/data-model.md`, `AGENTS.md` and `CLAUDE.md` (shown to you first).
- **Reuse:** `ownerOf()`, `resultPublicId()`, `withTimeout()`, `settleJobs()`, `getUsage()`, `ManageButton`, `NavItem`, `CornerFrame`, `Barcode`, `Pill`.

## Verification

- `npm run lint`, `typecheck`, `build`, `check:db`, `check:jobs`, `check:credits`, `check:uploads`, and plan 12's `check:sweep` and `audit:credits`.
- **Proof of the principle (`npm run check:delete`):** made-up workspaces and tiny uploaded pictures. Stop the account deletion after each step, run it again, and end with no pictures, no rows and no user. Also: delete twice at once, delete while a prompt is being sent, and confirm a neighbor workspace is untouched.
- **Clerk's real behavior, on the dev instance with throwaway `+clerk_test` users:** a team's only admin leaves, its chats stay with "Former member", and its test plan won't renew; a team with one member is gone. Ada, Sam and Nia are not deleted.
- **Browser, 1440 and 390 px:** `/profile` in Personal, as team admin and as member, on Free and Pro; each Clerk link opens the right screen; both delete windows by keyboard.
- **Cost:** 0 generations.

## Risks and what you need to do

- **Turn off Clerk's own "Delete account"** in the dashboard's user settings. That button skips our cleanup. The check reads `deleteSelfEnabled` from Clerk and fails while it is on.
- Clerk's docs don't say what deleting a user does to their subscription or to a team left without an admin. The plan cancels explicitly and tests the rest. If Clerk refuses to delete a team's only admin, I stop and ask.
- The identity check, the billing calls and the window start path are beta or experimental in Clerk, so recheck them at each upgrade.
- An upload signed just before deletion stays valid for an hour, so a photo uploaded after the 70 s pass would remain.
- Cloudinary may keep a cached copy for a while if CDN invalidation isn't enabled on the account.

## Result

Shipped as planned. `/profile` shows the person's Clerk details, the open workspace's plan and usage, the reset date and links into Clerk's windows. A chat can be deleted from the list, and an account from `/profile`, images first and Clerk last.

Differences from the plan:
- It was built in a worktree cut from plan 12's branch before that plan closed, and plan 12's last commits were merged in. Both had written a `deleteImages()`. Plan 12's is the base now, and `deleteSavedImages()` looks for each id as both private and public.
- Account deletion also stops if a team would be deleted that the window didn't name, because its last other member just left.
- `Sheet` now ignores the close event of a window opened inside it. Without that, the trash button in the phone drawer closed the drawer and hid the question.
- `/profile` settles late jobs first, like the studio pages. A person whose account is already gone sees "This account has been deleted" until their token runs out.
- The account deletion window closes before Clerk's identity check opens, because Clerk's window would be behind it.

Checked:
- `lint`, `typecheck`, `build`, `check:db` (28 checks), `check:jobs`, `check:sweep`, `check:credits`, `check:uploads`, `check:billing`, and `audit:credits` (45 jobs, 5 counters, 0 mismatches after a real chat deletion). `check:jobs` failed once while it ran beside `check:sweep`, and passed alone.
- `check:delete`: all 36 pass, the last one once the user turned off Clerk's own "Delete account" button in the development instance. Account deletion was stopped after every step and run again, and it finished each time. Of 12 prompts racing a delete, 4 won and 8 were refused, and none was half saved.
- A real failure: Cloudinary's hourly limit ran out in the middle of a test. The page said the account was still there, a second press skipped the billing already stopped, and a third after the reset finished it.
- Clerk, with throwaway users and test payments: Pro ended at once. The team left without an admin kept its plan until 20 Jan 2027 and won't renew. The team with no other member was deleted. Clerk let a team's only admin go.
- Browser: `/profile` at 1440 px on Free, Pro and Team and at 390 px on Free, Clerk's billing and security windows, both questions by keyboard, and the phone drawer.

Not tested: `/profile` as a team member who isn't an admin, with a profile picture, or with a connected Google account; a canceled plan's "Ends on" date; more than 100 images in one workspace; and the cleanup 70 s after an account is deleted.

Spent: 0 generations. Test payments only.

One prompt that would have produced this in one pass: "Delete images, then rows, then the Clerk user, each step counting already done as done, with row locks against new prompts. Refuse while an ad may still arrive. Name the teams that go in the confirmation. Don't run the deletion in a transition, because signing out changes the page."

## What we learned

Delete what can only be found through something else first. The rows are the only list of images, and the account is what lets someone press the button again. That order is why a failed step needs no repair code, only a second press.

The end of a deletion needs as much care as the deletion. The data was right at the first try, but the page got stuck: the session token outlives its user by up to a minute, and signing out inside a React transition waits for itself.

React sends a `<dialog>`'s close event to parent components, though the browser doesn't. Any dialog that can hold another must check that the event is its own.

Cloudinary's admin calls have an hourly limit shared by every project on the account (500 here). Tests that upload and delete use it up quickly.
