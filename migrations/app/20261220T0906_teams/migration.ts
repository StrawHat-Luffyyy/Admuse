#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/45a6a35774ee469c5a494f0767c0aaf6ad645ffd551fe707bf40ae76dd09d351/contract';
import startContract from '../../snapshots/45a6a35774ee469c5a494f0767c0aaf6ad645ffd551fe707bf40ae76dd09d351/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/663fdbc568195bd30870a87298071fca3708d94fa40e7a31d4b247fb2cbe2fdd/contract';
import endContract from '../../snapshots/663fdbc568195bd30870a87298071fca3708d94fa40e7a31d4b247fb2cbe2fdd/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col, sql } from '@prisma/orm-postgres/migration';
import postgres from '@prisma/orm-postgres/runtime';
import { contractFromJson } from '@prisma/orm-postgres/static';

// Builds the backfill's queries. It connects lazily, so nothing is opened here.
const { sql: db, contract } = postgres({ contract: contractFromJson<End>(endContract) });

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      ...this.renameTable({ schema: 'public', table: 'User', to: 'Workspace' }),
      ...this.renameColumn({
        schema: 'public',
        table: 'Chat',
        column: 'userId',
        to: 'workspaceId',
      }),
      ...this.renameColumn({
        schema: 'public',
        table: 'Message',
        column: 'userId',
        to: 'workspaceId',
      }),
      ...this.renameColumn({
        schema: 'public',
        table: 'Asset',
        column: 'userId',
        to: 'workspaceId',
      }),
      ...this.renameColumn({
        schema: 'public',
        table: 'Generation',
        column: 'userId',
        to: 'workspaceId',
      }),
      ...this.renameColumn({
        schema: 'public',
        table: 'UsagePeriod',
        column: 'userId',
        to: 'workspaceId',
      }),
      ...this.renameColumn({
        schema: 'public',
        table: 'CreditEntry',
        column: 'userId',
        to: 'workspaceId',
      }),
      this.dropIndex({ schema: 'public', table: 'Chat', index: 'chat_history_6063894f' }),
      this.dropCheckConstraint({
        schema: 'public',
        table: 'Message',
        constraint: 'message_role_fields_17375324',
      }),
      this.addColumn({
        schema: 'public',
        table: 'Message',
        column: col('senderId', 'text', { codecRef: { codecId: 'pg/text@1' } }),
      }),
      // Until now every chat was personal, so its owner wrote its prompts.
      this.dataTransform(contract, 'backfill-message-sender', {
        check: () =>
          db.public.Message.select('id')
            .where((f, fns) => fns.and(fns.eq(f.role, 'user'), fns.eq(f.senderId, null)))
            .limit(1),
        run: () =>
          db.public.Message.update((f) => ({ senderId: f.workspaceId })).where((f, fns) =>
            fns.and(fns.eq(f.role, 'user'), fns.eq(f.senderId, null)),
          ),
      }),
      this.addCheckConstraint({
        schema: 'public',
        table: 'Message',
        constraint: 'message_role_fields_1d6056fa',
        expression: sql`("role" = 'user' AND "senderId" IS NOT NULL AND "action" IS NOT NULL AND char_length("text") <= 500) OR ("role" = 'assistant' AND "senderId" IS NULL AND "action" IS NULL AND "sourceAssetId" IS NULL)`,
      }),
      this.createIndex({
        schema: 'public',
        table: 'Chat',
        index: 'chat_history_9b6bae41',
        expression: sql`"workspaceId", "updatedAt" DESC`,
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
