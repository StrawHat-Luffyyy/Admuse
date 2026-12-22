# AdMuse data model

This is the agreed database design, settled in a design session on 2026-12-16, with teams added by plan 08 on 2026-12-20 and rate limits by plan 14 on 2026-12-22. The database plan builds `prisma/contract.prisma` from this file. Change it only with the user, and with a migration.

## What is not stored

- **Clerk** owns email, name and plan, and who belongs to which team. The database keeps only Clerk ids, and names are read from Clerk when a team chat is shown.
- **Signed URLs** cover crops, headline renders, format resizes and downloads, which all cost 0. Nothing about them is stored.
- **Cloudinary** holds the pixels. The database stores each image's public id and size.

## Diagram

```mermaid
erDiagram
  Workspace ||--o{ Chat : owns
  Workspace ||--o{ UsagePeriod : "counts per month"
  Workspace ||--o{ Generation : "is charged for"
  Workspace ||--o{ CreditEntry : "has ledger"
  Generation |o--o{ CreditEntry : "charge and refund"
  Chat ||--o{ Message : has
  Chat ||--o{ Asset : has
  Chat |o--o| Asset : "selected"
  Message |o--o{ Generation : starts
  Asset ||--o{ Asset : "parent of"
  Asset |o--o{ Generation : "source of"
  Generation |o--o| Asset : produces

  Workspace {
    text id PK "Clerk user id or organization id"
    timestamptz createdAt
  }
  Chat {
    uuid id PK
    text workspaceId FK
    text title
    uuid selectedAssetId FK "nullable"
    timestamptz createdAt
    timestamptz updatedAt
  }
  Message {
    uuid id PK
    uuid chatId FK
    text workspaceId FK
    int seq
    text role "user | assistant"
    text senderId "user rows only, Clerk user id"
    text text
    text action "user rows only"
    uuid sourceAssetId FK "nullable"
    timestamptz createdAt
  }
  Asset {
    uuid id PK
    uuid chatId FK
    text workspaceId FK
    text kind "product | variation | fill | fill_tall | upscale"
    uuid parentId FK "nullable"
    uuid rootId FK "nullable"
    uuid generationId FK "nullable, unique"
    text publicId UK
    text providerAssetId "nullable"
    int width
    int height
    text format
    text headline "nullable"
    timestamptz createdAt
  }
  Generation {
    uuid id PK
    text workspaceId FK
    uuid chatId FK
    uuid messageId FK "nullable"
    int slot
    text action
    uuid sourceAssetId FK "nullable"
    text prompt "nullable"
    int cost
    date periodStart
    text status "queued | running | succeeded | failed"
    text idempotencyKey UK
    text providerTaskId "nullable"
    text error "nullable"
    timestamptz deadlineAt
    timestamptz createdAt
    timestamptz startedAt "nullable"
    timestamptz finishedAt "nullable"
  }
  UsagePeriod {
    text workspaceId PK, FK
    date periodStart PK
    int used
  }
  CreditEntry {
    uuid id PK
    text workspaceId FK
    date periodStart
    int delta
    text kind "charge | refund | grant | adjustment"
    uuid generationId FK "nullable"
    text reason "nullable, why"
    timestamptz createdAt
  }
  RateLimit {
    text key PK "rule and subject"
    timestamptz windowStart PK
    int count
  }
```

## Tables

### Workspace

Who owns a row: one person or one team. The only purpose of this row is to give foreign keys something to point at.

| Column | Type | Notes |
|---|---|---|
| `id` | text, PK | The Clerk user id (`user_…`) for a personal workspace, or the Clerk organization id (`org_…`) for a team. |
| `createdAt` | timestamptz | |

- The id comes only from the session: the open team, or the user when none is open. No request ever names a workspace.
- The row is inserted with an upsert on the workspace's first write. No webhook is needed to create it.
- Every table but RateLimit cascades from Workspace, so deleting the row removes everything it owns.

### Chat

One ad project. It has one product photo and a conversation.

| Column | Type | Notes |
|---|---|---|
| `id` | uuid, PK | |
| `workspaceId` | text → Workspace | On delete cascade. |
| `title` | text | 1 to 60 characters. It's set from the first prompt and can be renamed later. |
| `selectedAssetId` | uuid → Asset, nullable | The image shown in the preview. On delete no action (see below). |
| `createdAt`, `updatedAt` | timestamptz | `updatedAt` moves with each new message. |

- Unique `(id, workspaceId)`, which child tables point at with composite foreign keys, so a child can never belong to another workspace's chat.
- Index `(workspaceId, updatedAt desc)` for the history list.
- The selected asset must be a succeeded asset of the same chat. A composite FK `(id, selectedAssetId)` → `Asset(chatId, id)` enforces it, with **on delete no action**. Set null won't work here: on a composite key it clears every referencing column, and `id` is the chat's own primary key. No action is safe because assets are never deleted one at a time (invariant 6). They only go when their chat is deleted, and the chat row is gone by the time the check runs at the end of the statement. Read the planned migration SQL to confirm the key is `NO ACTION` and not `RESTRICT`, because `RESTRICT` checks straight away and would block the chat delete.
- **One product photo per chat, fixed for the chat's life.** A new photo means a new chat, and photos are not shared between chats.
- **History by plan.** Free users list chats updated in the last 30 days, and Pro users (`full_history`) list every chat. Older chats are hidden, never deleted, so upgrading shows them again. This is a query filter only.

### Message

A chat's conversation. Each turn is two rows: the user's prompt and the assistant's reply.

| Column | Type | Notes |
|---|---|---|
| `id` | uuid, PK | |
| `chatId`, `workspaceId` | → Chat(id, workspaceId) | On delete cascade. |
| `seq` | int | Unique `(chatId, seq)`. Messages are ordered by this, never by time. |
| `role` | text | `user` or `assistant`. |
| `senderId` | text, nullable | The Clerk user who sent the prompt. Set on user rows only (check). It has no foreign key, because it says who did something and not who owns it. |
| `text` | text | Check: 500 characters at most on user rows. |
| `action` | text, nullable | `generate`, `edit`, `background` or `remove`. Set on user rows only. |
| `sourceAssetId` | uuid → Asset, nullable | The image an edit starts from. Required when the action is `edit`, `background` or `remove`, and empty otherwise (check). |
| `createdAt` | timestamptz | |

- Only the prompt pills create messages. Headline, crop, the 16 by 9 and 9 by 16 fills and upscale act on the preview without adding a turn.
- Generations attach to the assistant row, which is the row the studio polls.

### Asset

One row per real image in Cloudinary: the uploaded product photo, or an AI result that succeeded.

| Column | Type | Notes |
|---|---|---|
| `id` | uuid, PK | |
| `chatId`, `workspaceId` | → Chat(id, workspaceId) | On delete cascade. |
| `kind` | text | `product`, `variation`, `fill` (16:9), `fill_tall` (9:16) or `upscale`. |
| `parentId` | uuid → Asset, nullable | The image this one was made from. |
| `rootId` | uuid → Asset, nullable | The variation that started this chain. A variation from Generate is its own root. |
| `generationId` | uuid → Generation, nullable, unique | The job that made it. On delete cascade (both go together when their chat is deleted). |
| `publicId` | text, unique | `generations/<generationId>-<code>` for results, or the upload's public id, which the server chose. |
| `providerAssetId` | text, nullable | Cloudinary's own id for the image, which never changes. The image model needs it, and saving it saves a lookup per ad. Images from before plan 14 have none and are looked up. |
| `width`, `height` | int | |
| `format` | text | |
| `headline` | text, nullable | 80 characters at most. This is the only column that changes in place. A new version starts with its source's headline, and a `fill`, `fill_tall` or `upscale` never has one: the headline is drawn over it from its parent. |
| `createdAt` | timestamptz | |

- Unique `(chatId, id)`, which `Chat.selectedAssetId` points at.
- Checks: a `product` has no parent, root or generation, and every other kind has all three.
- Partial unique `(chatId) where kind = 'product'`, so a chat has exactly one product.
- Index `(rootId)` lists an image's versions. Going back to a version only sets `Chat.selectedAssetId`, which is free and copies nothing.
- `fill`, `fill_tall` and `upscale` assets stay hidden under their parent, which is the ad, or for the upscale of a 16:9 or 9:16 picture its fill. The gallery shows the ad, and downloads use the stored version (an `upscale` only on plans with HD).
- Only images that succeeded become Assets. A failed variation exists only as its Generation row.
- Every Cloudinary image carries its owner's tag, `user:<id>` or `team:<id>`, so a workspace's images can be deleted by tag.

### Generation

Every paid AI job. It's the job queue. The credit ledger is CreditEntry.

| Column | Type | Notes |
|---|---|---|
| `id` | uuid, PK | The result lives at `generations/<id>-<code>`. The code is made from the id and `CLOUDINARY_API_SECRET`. |
| `workspaceId` | text → Workspace | On delete cascade. |
| `chatId` | uuid → Chat | On delete cascade. Fill (16:9 and 9:16) and upscale jobs have a chat too. |
| `messageId` | uuid → Message, nullable | Null for fill and upscale, which add no message. On delete cascade. |
| `slot` | int | The variation's position in its message, starting at 0. |
| `action` | text | `generate`, `edit`, `background`, `remove`, `fill`, `fill_tall` or `upscale`. |
| `sourceAssetId` | uuid → Asset | The input image: the product for Generate, otherwise the image being changed. On delete cascade. |
| `prompt` | text, nullable | A copy of what was sent to the provider. Null for fill and upscale. |
| `cost` | int | Check: `cost > 0`. |
| `periodStart` | date | The UTC month this job was charged to. |
| `status` | text | `queued`, `running`, `succeeded` or `failed`. |
| `idempotencyKey` | text, unique | The client's submit id, then `:`, then the slot. |
| `providerTaskId` | text, nullable | Cloudinary's task id, once the job has started. |
| `error` | text, nullable | A short reason when the job failed. |
| `deadlineAt` | timestamptz | 10 s after this, a studio visit, an open chat's poll or the daily sweep finishes or refunds the job. If Cloudinary can't answer, it is refunded 1 hour after this. |
| `createdAt`, `startedAt`, `finishedAt` | timestamptz | `startedAt` and `finishedAt` are nullable. |

- Partial unique `(sourceAssetId, action) where action in ('fill','fill_tall','upscale') and status <> 'failed'` allows at most one live or finished job of each kind per image, so an ad can have both a 16:9 and a 9:16.
- Index `(status, deadlineAt)` for the sweeper, and `(messageId, slot)` for the studio's poll.
- **Retry.** A failed slot can be retried with a new row that has the same `(messageId, slot)` and a new key. The failed row stays failed, and the UI shows the newest attempt in each slot.

### UsagePeriod

Generations used per workspace per UTC calendar month. A team has its own count, separate from its members'.

| Column | Type | Notes |
|---|---|---|
| `workspaceId` | text → Workspace | On delete cascade. |
| `periodStart` | date | The first day of the UTC month. |
| `used` | int | Check: `used >= 0`. |

- PK `(workspaceId, periodStart)`. The row is created by the first charge of the month.
- The limit is not stored. `lib/entitlements.ts` reads it from the plan when the charge happens.
- This is the fast counter the conditional charge checks. CreditEntry explains every change to it.

### CreditEntry

The credit ledger. It's append-only: every change to `UsagePeriod.used` is one row here, written in the same transaction.

| Column | Type | Notes |
|---|---|---|
| `id` | uuid, PK | |
| `workspaceId` | text → Workspace | On delete cascade. |
| `periodStart` | date | The month this entry counts against. |
| `delta` | int | Check: not 0. Positive uses credits, negative gives them back. |
| `kind` | text | `charge`, `refund`, `grant` or `adjustment`. |
| `generationId` | uuid → Generation, nullable | Set when a `charge` or `refund` is written, and empty for `grant` and `adjustment` (check). On delete set null, so the entry outlives a deleted chat's jobs. |
| `reason` | text, nullable | Why the credits moved, in 200 characters at most. Required for every kind except `charge` (check). A refund copies its job's `error`, cut to 200 characters, so the cause survives after the job is deleted with its chat. A grant or adjustment says who made it and why. |
| `createdAt` | timestamptz | |

- Partial unique `(generationId, kind) where kind in ('charge','refund')`: each job is charged once and refunded at most once.
- Index `(workspaceId, periodStart)` for the audit and for a usage history.
- Rows are never deleted, except by the cascade when an account is deleted. The only update is the database setting `generationId` to null when its chat is deleted.
- `grant` and `adjustment` cover what no job does: support giving generations back, promos, top-up packs, rollover. A grant is a negative delta in the current month.

### RateLimit

How often something was asked for in one window of time. The rules are in `lib/rate-limits.ts`.

| Column | Type | Notes |
|---|---|---|
| `key` | text | The rule and who it counts for, like `prompts:user_…`. Check: 1 to 200 characters. |
| `windowStart` | timestamptz | When this window began, by the database's clock. |
| `count` | int | Check: `count > 0`. |

- PK `(key, windowStart)`. One conditional upsert counts and checks at once, so many requests together can't pass the limit.
- No foreign key to Workspace, on purpose: deleting an account must not reset its counters. A key can hold a Clerk user id, so the sweep deletes rows older than 2 days.

## Credits

1. **Charge.** One transaction inserts the user message, the assistant message and one Generation row per slot (status `queued`). It upserts the month's UsagePeriod row and runs one conditional update through `db.raw.sql`: `used = used + cost where used + cost <= limit`. If no row changes, the whole transaction rolls back. Otherwise it inserts one `charge` CreditEntry per Generation, with `delta = cost`.
2. **All or nothing.** A request that doesn't fit charges nothing. The UI says how many generations are left and offers that many instead.
3. **Refund.** Moving a job to `failed` decrements the UsagePeriod row for that job's own `periodStart` and inserts a `refund` CreditEntry with `delta = -cost` and the job's error as `reason`, in the same transaction, even if the month has changed since.
4. **Grant or adjustment.** An admin script changes `used` by the delta, never below 0, and inserts the CreditEntry with a `reason`, in one transaction. Nothing else changes `used`.
5. **Audit.** For every workspace and month, `sum(delta)` in CreditEntry must equal `used`. Also, every Generation that isn't `failed` has a charge and no refund, and every `failed` one has both. Jobs made before billing (plan 11) have neither, and they get no refund. Entries whose job was deleted with its chat still count in the sum. `npm run audit:credits` checks this in one read, changes nothing, and expects a charge only for jobs saved since billing went live (`BILLING_SINCE` in `lib/data/audit.ts`).
6. **Plan change.** Limits are read at charge time. After a downgrade, if `used` is already over the new limit, new charges are refused until the next month, and nothing goes negative.

## Deleting

The rule: delete what can only be found through something else before deleting that something else. The rows are the only list of a chat's images, and the Clerk account is what lets the person press the button again, so images go first and Clerk goes last (plan 13).

**A chat.** `deleteChat()` in `lib/deletion.ts`. Whoever sent its first prompt or a team admin may do it, and in Personal the owner. It is refused while the chat is **busy**: a job is `queued` or `running`, or failed at its deadline less than 10 minutes ago, because Cloudinary may still deliver that picture.

1. Collect the public ids of the chat's assets, and of the result of every job.
2. Delete those images. If this fails the chat is still listed, so the user tries again.
3. In one transaction, lock the chat row, check again that it isn't busy and has no new job, and delete it. Its messages, assets and Generation rows cascade, prompts included. Their CreditEntry rows stay, with `generationId` set to null.

The ledger keeps every charge and refund, so deleting a chat never hands credits back, and the audit still adds up. Nothing the user wrote is left behind.

**An account.** `deletionSteps()` in `lib/account/delete.ts`, started from `/profile`. Every step counts work already done as done, so a failed run is finished by running it again.

1. End the billing. A team left without an admin keeps its plan until the paid period ends.
2. Delete each team that has no other member: images, then the Workspace row, then the Clerk team.
3. Delete the person's images, by id and by the tag `user:<id>`.
4. Delete their Workspace row, which cascades to every table.
5. Delete the Clerk user.

Chats they made in a team with other members stay with the team, and their prompts show "Former member". A session token outlives its user by up to a minute, so steps 3 and 4 run once more 70 s later.

**Not built.** Deleting a user or a team in Clerk's dashboard leaves our rows and images, because no webhook listens for it. Team admins can't delete a team in Clerk for the same reason.

## How the invariants map

| # | Invariant | Where it lives |
|---|---|---|
| 1 | Ownership | `workspaceId` on every table. Composite FKs to `Chat(id, workspaceId)`. Every query in `lib/data/` filters by `workspaceId`. |
| 2 | Credits move only in a transaction | The UsagePeriod conditional update and its CreditEntry insert run in the same transaction as the Generation inserts and the refund. |
| 3 | Idempotency | `Generation.idempotencyKey` is unique. A repeat raises 23505 and gets back the rows that already exist. The CreditEntry partial unique blocks a second charge or refund for the same job. |
| 4 | Status moves forward only | The `status` changes with `updateMany` filtered on the expected status. A failure refunds in the same transaction. |
| 5 | No transaction across a network call | Charge, then start, then complete or fail. Cloudinary deletes run before the transaction that removes the rows. |
| 6 | Asset pixels are immutable | Edits insert a new Asset with `parentId` and `rootId`. Only `headline` and `Chat.selectedAssetId` change in place. |
| 7 | Derive cheap, store expensive | Crops, headlines and formats are signed URLs. Fills and upscales are Assets, limited by the partial unique index on Generation. |
| 8 | Deterministic public IDs | `Asset.publicId = generations/<Generation.id>-<code>`. |
| 9 | Validate at every boundary | Check constraints (lengths, kinds, cost, used) back up the zod schemas. |
| 10 | Every external call has a timeout | `Generation.deadlineAt` and the sweeper's index. |
