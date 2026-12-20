# 08 · Teams

Status: done

**Request:** Add teams with Clerk organization using the Clerk plugins. From the account menu, a user can create a team, invite people, accept invitations, and switch between personal and their teams. Everything they make belongs to whichever one is open in their session. Teammates see and continue the team's chats, with each prompt showing who sent it, and chats from anywhere else are not found. Keep everyone's existing chats as their personal ones.

## Context

Every row, query, job and Cloudinary path is owned by `userId`, so nothing can be shared today. This plan makes the owner a **workspace**: a person (`user_…`) or a Clerk organization (`org_…`). A personal workspace's id is the user's own id, so existing chats are already personal ones and no row needs a new owner.

Checked while planning:
- The "Muse" dev instance already has organizations on, personal accounts allowed, 5 members per team, and no organizations yet.
- `Switcher` from `@clerk/nextjs/preview` (installed, 7.15.0) has every menu action requested. No new dependency.
- Clerk keeps the open team per tab, but the session cookie is shared by the browser and follows the active tab. Background requests from another tab can carry the wrong team.
- Prisma 8 treats a rename as drop and add unless told `--rename old:new`.

## Decisions

Chosen by you:
- **Menu:** Clerk's preview `Switcher`. The version is pinned, so recheck the menu at each Clerk upgrade.
- **Allowance:** a team has its own monthly count, and the credits pill shows the open workspace's.
- **Freshness:** an open team chat refreshes when you return to its tab.

Defaults, say so if you want one changed:
- Only team admins invite and remove people, and the creator is the admin (Clerk's default roles). Every member can see, continue, retry and select in all team chats.
- The selected version is shared by the team, like the chat itself.
- Chats stay with the team when their author leaves. A chat can't move between workspaces.
- In a team, prompts show "You" or the teammate's name, with initials in the existing circle. Personal chats look as they do now.
- Switching, creating or leaving a team lands on `/studio`.
- Admins still can't delete a team (already off in Clerk), because nothing would clean up its chats yet.

## Out of scope

Billing and limits, team deletion and the `organization.deleted` / `user.deleted` webhooks, live presence, custom roles, moving chats, and per-person selection.

## Design

**Principle:** tenancy is one key. Every row has one owner, that key comes only from the session, and who did something is a separate fact.

**Data** (one migration, `teams`)
- Rename table `User` to `Workspace`, and `userId` to `workspaceId` on Chat, Message, Asset, Generation, UsagePeriod and CreditEntry, including their keys and indexes. Composite foreign keys still stop a child row from joining another workspace's chat.
- Add `Message.senderId` (Clerk user id, no foreign key). Backfill user prompts from `workspaceId`, then extend the `message_role_fields` check: user rows must have a sender, assistant rows must not.
- Names are never copied. They are read from Clerk when shown.

**Session.** `requireUserId()` becomes `requireWorkspace()` in `lib/auth.ts`, returning `{ workspaceId: orgId ?? userId, userId }`. `WorkspaceId` is a branded type, so passing a user id where a workspace is needed fails typecheck. No client input ever names a workspace.

**Flow**
1. The menu calls Clerk's `setActive`, the session changes, and the app lands on `/studio` with a fresh chat list.
2. Pages, actions and the status route call `requireWorkspace()`, then filter by `workspaceId`. Jobs carry it through `after()`, so switching while an ad is being made changes nothing.
3. Sending saves `senderId` from the session in the existing transaction.
4. In a team, the chat page collects the sender ids and makes one Clerk `getUserList` call [network call, 3 s timeout, cached about 5 minutes], outside any transaction. Pass `limit`, because the default is 10.

**Cloudinary.** Personal stays `admuse/users/<id>` with tag `user:<id>`. Teams use `admuse/teams/<orgId>` with tag `team:<orgId>`. One helper maps a workspace id to both. Existing images don't move.

**Two tabs**
- Status polling sends the tab's own `getToken()` as a bearer token, so a background tab keeps following its own team's jobs.
- The refresh on return waits for Clerk to restore that tab's session first.
- A photo signed in one workspace isn't found from another, so a mismatched submit fails with "Add it again" and never lands in the wrong place.

**Invariants**
- 1 (ownership) changes wording from `userId` to `workspaceId`, with the same 404 for "not yours" and "not found".
- 2 and 3 keep their rules, with credits counted per workspace.
- 5 and 10 hold: the Clerk call is outside transactions and has a timeout.

**Failure modes**
- Clerk can't give names: the chat still loads and shows "Teammate". Failures aren't cached.
- A sender deleted their account: "Former member".
- Someone is removed from a team: access ends when their session token refreshes, normally within about a minute.
- Two teammates send at once: the existing `seq` retry handles two. Raise it from 2 to 5 attempts, the team size.
- The migration fails partway: confirm in the planned SQL that it runs in one transaction, so it rolls back whole.

**Trade-off.** The strongest alternative keeps `userId` and adds a nullable `teamId`. It changes fewer names, but every query needs two conditions, and forgetting one leaks a team's chats. One required key can't be half applied.

## Steps

- [x] 1. Save this plan as `prompts/08-teams.md`, index it, and branch `feat/08-teams` from `feat/07-edits` (07 isn't merged). (check: clean tree)
- [x] 2. Update `docs/data-model.md` and `prisma/contract.prisma`, emit, then plan the migration with `--rename` for the table and each field. Add the sender backfill before the new check. (check: the SQL has renames only, with no dropped table or column)
- [x] 3. Record row counts and chats per owner, confirm a database backup exists, then apply. (check: counts and owners match, `migration status` is clean, `check:db` passes with new sender cases)
- [x] 4. Move `lib/auth.ts`, `lib/data/`, `lib/jobs/`, `lib/cloudinary/`, actions, pages, the status route, seed and scripts to `workspaceId`, and save `senderId`. (check: typecheck, `check:jobs` and `check:uploads` with new team cases)
- [x] 5. Put `Switcher` in `AccountButton` for both variants. Map its `--cl-*` variables to our tokens in `globals.css`, in the `clerk` layer with a light color scheme. In the phone drawer use Mosaic's `PortalProvider`, since it has its own portal context. (check: every menu action works in the header, the sidebar and the drawer)
- [x] 6. Show senders with `lib/senders.ts` and a `sender` prop on `MessageBubble`. Add the state to `/design-system`. (check: screenshots at 1440 and 390 px)
- [x] 7. Add the bearer token to polling and the refresh on return. Add "It may belong to another team" to the studio's not found page. (check: the two-tab test below)
- [x] 8. Invitation emails. Links from Clerk's own UI can't carry a redirect, so people would land on Clerk's hosted pages and then `/`, which is still the scaffold. Set the dev instance's paths to `/sign-in`, `/sign-up` and home `/studio`, with a dry run first. (check: open a real invitation link signed in, signed out and as a new user)
- [x] 9. Run all checks, write the Result, propose the AGENTS.md edits, and hand off.

## Files

- **Create:** `lib/senders.ts`, `prompts/08-teams.md`, `migrations/app/<time>_teams/`
- **Change, data and session:** `prisma/contract.prisma`, `lib/auth.ts`, `lib/data/{studio,generations,types}.ts`, `lib/jobs/run.ts`, `lib/cloudinary/{uploads,generate,effects}.ts`, `app/studio/**`
- **Change, UI:** `components/account-button.tsx`, `components/studio/{message-bubble,chat-workspace,chats-drawer,use-generation-status}`, `lib/clerk-appearance.ts`, `app/globals.css`, `app/design-system/_components/states.tsx`
- **Change, checks and docs:** `prisma/{seed,check-constraints}.ts`, `scripts/check-*.ts`, `docs/data-model.md`, `AGENTS.md`, `CLAUDE.md`
- **Reuse:** `withTimeout` (`lib/cloudinary/client.ts`), `isUniqueViolation` and `wasSubmitted` (`lib/data/generations.ts`)

## Cost

No image generations: only 12 image credits are left this month, and one prompt takes 14. The browser test uses a team chat built from plain uploads, then one or two Remove runs (about 0.05 plan credits each).

## Verification

- `npm run lint`, `typecheck`, `build`, `check:db`, `check:jobs`, `check:uploads`, `npx prisma migration status`.
- **Proof of the principle** (`check:jobs`): two members of one team can both read, send, retry and select. The same two people in their personal workspaces, and in another team, get "missing" for every function. Five members sending at once all get saved.
- **Browser,** with Ada and a second `+clerk_test` user:
  1. Ada's existing chats are all under Personal.
  2. Ada creates a team, which opens with no chats, and invites the second user.
  3. The second user accepts from the menu, opens the team's chat, and runs Remove. Ada returns to her tab and sees that prompt with their name.
  4. The team chat's URL opened from Personal shows not found, and so does a personal chat's URL from the team. The response contains none of the chat's data.
  5. **Two tabs:** start a job in the team tab and switch the other tab to Personal. The team tab still finishes, and returning to it doesn't show not found.
  6. Remove the second user. Their access ends.
- Compare screenshots at 1440 and 390 px, with the menu and the drawer open.

## Risks

- **Shared database.** Once step 3 runs, `main` and `feat/07-edits` no longer work against this database. Undoing it needs a reverse rename migration.
- **Preview menu.** If `Switcher` fails with Cache Components or in the drawer, stop and ask before falling back to `UserButton` with our own rows.
- **Invitation paths (step 8)** are the least documented part. If the dev instance ignores them, invitations still work from the menu, and I'll report what the email link does.
- **Free teams.** With an allowance per team, one person could create many teams for free ads. Billing (next plan) must close this, for example by giving allowances only to paid teams. Until then, keep sign-ups closed, as now.

## Result

Built on `feat/08-teams`. One migration (`teams`), no new dependency.

- **Existing chats kept.** Row counts and ids per owner were identical before and after the migration. Every old prompt has its owner as sender.
- **Browser pass with Ada (admin), Sam (member) and Nia (new account):** create a team, invite, accept from the menu, switch, read and continue each other's chat, and see names on prompts. The menu works in the header, the sidebar and the phone drawer.
- **Not found, both ways:** a team chat opened from Personal, a personal chat opened from the team, and a team chat opened by someone not in it. None of the responses held the chat's title or prompt.
- **Removal:** a removed member with the chat open lost access after 54 seconds, when their session token expired.
- `check:jobs` (48 checks), `check:uploads` (23), `check:db` (28), lint, types and build pass. No secret from `.env` is in the browser bundle.
- **Spent:** 2 Remove runs, about 0.1 plan credits. No image credits.

Differences from the plan:
- **Polling doesn't send the tab's own token.** It worked for the poll, but the page refresh that follows uses the shared cookie, so a background tab got "This chat doesn't exist" when its job finished. Polls now use the cookie too: while another tab's team is in it, the tab waits, and it refreshes only once the cookie can see the chat.
- **The chat page renders `ChatNotFound` instead of calling `notFound()`.** Next keeps its not-found page until the path changes, so a refresh could never bring the chat back. The page was already HTTP 200, and `noindex` is now set in its metadata.
- The refresh on return lives in the studio's layout (`RefreshOnReturn`), so it also covers the chat list and personal chats.
- Clerk's wording says "team". The menu takes its text from `UIProvider`, and the windows it opens take theirs from `ClerkProvider`.

Known limits:
- **Invitation links on the dev instance end on Clerk's own page.** The invitation is accepted, but Clerk says it "cannot redirect to your application". The `paths` settings accept only relative paths and changed nothing, so they were set back to empty. Accepting from the account menu works. Check the link again on a production instance with a real domain.
- Nothing outside the menu shows that an invitation is waiting.
- A team's free allowance is its own, so one person could make many teams. Billing must close this.

Not tested: the two-tab case with real window focus. The browser pane reports every tab as focused, so the test set each tab's focus by hand. Also not tested: "Former member", and the fallback when Clerk can't return names.

## What we learned

- A per-tab choice on top of a per-browser cookie is two sources of truth. Anything a background tab does has to survive seeing the other tab's answer.
- "Not found" can be a passing state. It must be able to turn back into the page.
- Keeping the owner and the sender as separate facts let teams share chats without touching the ownership rule: every query still has one condition.
