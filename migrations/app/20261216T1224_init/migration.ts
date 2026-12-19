#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/45a6a35774ee469c5a494f0767c0aaf6ad645ffd551fe707bf40ae76dd09d351/contract';
import endContract from '../../snapshots/45a6a35774ee469c5a494f0767c0aaf6ad645ffd551fe707bf40ae76dd09d351/contract.json' with { type: 'json' };
import {
  Migration,
  MigrationCLI,
  checkExpression,
  col,
  fn,
  primaryKey,
  sql,
} from '@prisma/orm-postgres/migration';

export default class M extends Migration<never, End> {
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createSchema({ schema: 'public' }),
      this.createTable({
        schema: 'public',
        table: 'Asset',
        columns: [
          col('chatId', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('createdAt', 'timestamptz', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-string@1' },
          }),
          col('format', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('generationId', 'uuid', { codecRef: { codecId: 'pg/uuid@1' } }),
          col('headline', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('height', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('id', 'uuid', {
            notNull: true,
            default: fn(sql`gen_random_uuid()`),
            codecRef: { codecId: 'pg/uuid@1' },
          }),
          col('kind', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('parentId', 'uuid', { codecRef: { codecId: 'pg/uuid@1' } }),
          col('publicId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('rootId', 'uuid', { codecRef: { codecId: 'pg/uuid@1' } }),
          col('userId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('width', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'Asset_kind_check_2cc61f4a',
            sql`"kind" IN ('product', 'variation', 'fill', 'upscale')`,
          ),
          checkExpression(
            'asset_headline_length_7f31b8ef',
            sql`"headline" IS NULL OR char_length("headline") <= 80`,
          ),
          checkExpression(
            'asset_lineage_3baaa98e',
            sql`("kind" = 'product' AND "parentId" IS NULL AND "rootId" IS NULL AND "generationId" IS NULL) OR ("kind" <> 'product' AND "parentId" IS NOT NULL AND "rootId" IS NOT NULL AND "generationId" IS NOT NULL)`,
          ),
          checkExpression('asset_size_positive_40f8f4dd', sql`"width" > 0 AND "height" > 0`),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'Chat',
        columns: [
          col('createdAt', 'timestamptz', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-string@1' },
          }),
          col('id', 'uuid', {
            notNull: true,
            default: fn(sql`gen_random_uuid()`),
            codecRef: { codecId: 'pg/uuid@1' },
          }),
          col('selectedAssetId', 'uuid', { codecRef: { codecId: 'pg/uuid@1' } }),
          col('title', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('updatedAt', 'timestamptz', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-string@1' },
          }),
          col('userId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression('chat_title_length_f6b2e7d0', sql`char_length("title") BETWEEN 1 AND 60`),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'CreditEntry',
        columns: [
          col('createdAt', 'timestamptz', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-string@1' },
          }),
          col('delta', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('generationId', 'uuid', { codecRef: { codecId: 'pg/uuid@1' } }),
          col('id', 'uuid', {
            notNull: true,
            default: fn(sql`gen_random_uuid()`),
            codecRef: { codecId: 'pg/uuid@1' },
          }),
          col('kind', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('periodStart', 'date', { notNull: true, codecRef: { codecId: 'pg/date-string@1' } }),
          col('reason', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('userId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'CreditEntry_kind_check_d17f16b9',
            sql`"kind" IN ('charge', 'refund', 'grant', 'adjustment')`,
          ),
          checkExpression('credit_delta_not_zero_802491e6', sql`"delta" <> 0`),
          checkExpression(
            'credit_job_only_for_job_kinds_f8bcdd49',
            sql`"kind" IN ('charge', 'refund') OR "generationId" IS NULL`,
          ),
          checkExpression(
            'credit_period_month_start_4f1e68bd',
            sql`EXTRACT(DAY FROM "periodStart") = 1`,
          ),
          checkExpression(
            'credit_reason_length_e11b2cfb',
            sql`"reason" IS NULL OR char_length("reason") <= 200`,
          ),
          checkExpression(
            'credit_reason_required_472e1ca9',
            sql`"kind" = 'charge' OR "reason" IS NOT NULL`,
          ),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'Generation',
        columns: [
          col('action', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('chatId', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('cost', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('createdAt', 'timestamptz', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-string@1' },
          }),
          col('deadlineAt', 'timestamptz', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-string@1' },
          }),
          col('error', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('finishedAt', 'timestamptz', { codecRef: { codecId: 'pg/timestamptz-string@1' } }),
          col('id', 'uuid', {
            notNull: true,
            default: fn(sql`gen_random_uuid()`),
            codecRef: { codecId: 'pg/uuid@1' },
          }),
          col('idempotencyKey', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('messageId', 'uuid', { codecRef: { codecId: 'pg/uuid@1' } }),
          col('periodStart', 'date', { notNull: true, codecRef: { codecId: 'pg/date-string@1' } }),
          col('prompt', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('providerTaskId', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('slot', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('sourceAssetId', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('startedAt', 'timestamptz', { codecRef: { codecId: 'pg/timestamptz-string@1' } }),
          col('status', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('userId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'Generation_action_check_41d43407',
            sql`"action" IN ('generate', 'edit', 'background', 'remove', 'fill', 'upscale')`,
          ),
          checkExpression(
            'Generation_status_check_d0e38641',
            sql`"status" IN ('queued', 'running', 'succeeded', 'failed')`,
          ),
          checkExpression('generation_cost_positive_cfcee0f7', sql`"cost" > 0`),
          checkExpression(
            'generation_message_by_action_da875e00',
            sql`("action" IN ('fill', 'upscale')) = ("messageId" IS NULL)`,
          ),
          checkExpression(
            'generation_period_month_start_4f1e68bd',
            sql`EXTRACT(DAY FROM "periodStart") = 1`,
          ),
          checkExpression('generation_slot_not_negative_94d3e4c2', sql`"slot" >= 0`),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'Message',
        columns: [
          col('action', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('chatId', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('createdAt', 'timestamptz', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-string@1' },
          }),
          col('id', 'uuid', {
            notNull: true,
            default: fn(sql`gen_random_uuid()`),
            codecRef: { codecId: 'pg/uuid@1' },
          }),
          col('role', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('seq', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('sourceAssetId', 'uuid', { codecRef: { codecId: 'pg/uuid@1' } }),
          col('text', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('userId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'Message_action_check_25aff48d',
            sql`"action" IN ('generate', 'edit', 'background', 'remove')`,
          ),
          checkExpression('Message_role_check_207dfd80', sql`"role" IN ('user', 'assistant')`),
          checkExpression(
            'message_role_fields_17375324',
            sql`("role" = 'user' AND "action" IS NOT NULL AND char_length("text") <= 500) OR ("role" = 'assistant' AND "action" IS NULL AND "sourceAssetId" IS NULL)`,
          ),
          checkExpression('message_seq_positive_275e0eeb', sql`"seq" > 0`),
          checkExpression(
            'message_source_asset_64d09e6d',
            sql`COALESCE("action" IN ('edit', 'background', 'remove'), false) = ("sourceAssetId" IS NOT NULL)`,
          ),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'UsagePeriod',
        columns: [
          col('periodStart', 'date', { notNull: true, codecRef: { codecId: 'pg/date-string@1' } }),
          col('used', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('userId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [
          primaryKey(['userId', 'periodStart']),
          checkExpression(
            'usage_period_month_start_4f1e68bd',
            sql`EXTRACT(DAY FROM "periodStart") = 1`,
          ),
          checkExpression('usage_used_not_negative_af2c0a2b', sql`"used" >= 0`),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'User',
        columns: [
          col('createdAt', 'timestamptz', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-string@1' },
          }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.addUnique({
        schema: 'public',
        table: 'Asset',
        constraint: 'Asset_chatId_id_key',
        columns: ['chatId', 'id'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'Asset',
        constraint: 'Asset_generationId_key',
        columns: ['generationId'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'Asset',
        constraint: 'Asset_publicId_key',
        columns: ['publicId'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'Chat',
        constraint: 'Chat_id_userId_key',
        columns: ['id', 'userId'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'Generation',
        constraint: 'Generation_idempotencyKey_key',
        columns: ['idempotencyKey'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'Message',
        constraint: 'Message_chatId_seq_key',
        columns: ['chatId', 'seq'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Asset',
        index: 'Asset_chatId_userId_idx_78a5fc80',
        columns: ['chatId', 'userId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Asset',
        index: 'Asset_parentId_idx_6a68f597',
        columns: ['parentId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Asset',
        index: 'Asset_rootId_idx_d68d7552',
        columns: ['rootId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Asset',
        index: 'asset_one_product_per_chat_d1d6a80a',
        columns: ['chatId'],
        extras: { where: sql`"kind" = 'product'`, unique: true },
      }),
      this.createIndex({
        schema: 'public',
        table: 'Chat',
        index: 'Chat_id_selectedAssetId_idx_dd1b1d09',
        columns: ['id', 'selectedAssetId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Chat',
        index: 'Chat_userId_idx_a489d58a',
        columns: ['userId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Chat',
        index: 'chat_history_6063894f',
        expression: sql`"userId", "updatedAt" DESC`,
      }),
      this.createIndex({
        schema: 'public',
        table: 'CreditEntry',
        index: 'CreditEntry_generationId_idx_bba1b6e1',
        columns: ['generationId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'CreditEntry',
        index: 'CreditEntry_userId_idx_a489d58a',
        columns: ['userId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'CreditEntry',
        index: 'CreditEntry_userId_periodStart_idx_6ead9c6a',
        columns: ['userId', 'periodStart'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'CreditEntry',
        index: 'credit_one_charge_and_refund_per_job_a9db5ae4',
        columns: ['generationId', 'kind'],
        extras: { where: sql`"kind" IN ('charge', 'refund')`, unique: true },
      }),
      this.createIndex({
        schema: 'public',
        table: 'Generation',
        index: 'Generation_chatId_idx_53965835',
        columns: ['chatId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Generation',
        index: 'Generation_messageId_idx_3cdded8d',
        columns: ['messageId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Generation',
        index: 'Generation_messageId_slot_idx_3a4d4008',
        columns: ['messageId', 'slot'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Generation',
        index: 'Generation_sourceAssetId_idx_f510d878',
        columns: ['sourceAssetId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Generation',
        index: 'Generation_status_deadlineAt_idx_7e6a396d',
        columns: ['status', 'deadlineAt'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Generation',
        index: 'Generation_userId_idx_a489d58a',
        columns: ['userId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Generation',
        index: 'generation_one_live_fill_or_upscale_7b048870',
        columns: ['sourceAssetId', 'action'],
        extras: {
          where: sql`"action" IN ('fill', 'upscale') AND "status" <> 'failed'`,
          unique: true,
        },
      }),
      this.createIndex({
        schema: 'public',
        table: 'Message',
        index: 'Message_chatId_userId_idx_78a5fc80',
        columns: ['chatId', 'userId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Message',
        index: 'Message_sourceAssetId_idx_f510d878',
        columns: ['sourceAssetId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'UsagePeriod',
        index: 'UsagePeriod_userId_idx_a489d58a',
        columns: ['userId'],
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Asset',
        foreignKey: {
          name: 'Asset_chatId_userId_fkey',
          columns: ['chatId', 'userId'],
          references: { schema: 'public', table: 'Chat', columns: ['id', 'userId'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Asset',
        foreignKey: {
          name: 'Asset_parentId_fkey',
          columns: ['parentId'],
          references: { schema: 'public', table: 'Asset', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Asset',
        foreignKey: {
          name: 'Asset_rootId_fkey',
          columns: ['rootId'],
          references: { schema: 'public', table: 'Asset', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Asset',
        foreignKey: {
          name: 'Asset_generationId_fkey',
          columns: ['generationId'],
          references: { schema: 'public', table: 'Generation', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Chat',
        foreignKey: {
          name: 'Chat_id_selectedAssetId_fkey',
          columns: ['id', 'selectedAssetId'],
          references: { schema: 'public', table: 'Asset', columns: ['chatId', 'id'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Chat',
        foreignKey: {
          name: 'Chat_userId_fkey',
          columns: ['userId'],
          references: { schema: 'public', table: 'User', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'CreditEntry',
        foreignKey: {
          name: 'CreditEntry_generationId_fkey',
          columns: ['generationId'],
          references: { schema: 'public', table: 'Generation', columns: ['id'] },
          onDelete: 'setNull',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'CreditEntry',
        foreignKey: {
          name: 'CreditEntry_userId_fkey',
          columns: ['userId'],
          references: { schema: 'public', table: 'User', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Generation',
        foreignKey: {
          name: 'Generation_chatId_fkey',
          columns: ['chatId'],
          references: { schema: 'public', table: 'Chat', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Generation',
        foreignKey: {
          name: 'Generation_messageId_fkey',
          columns: ['messageId'],
          references: { schema: 'public', table: 'Message', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Generation',
        foreignKey: {
          name: 'Generation_sourceAssetId_fkey',
          columns: ['sourceAssetId'],
          references: { schema: 'public', table: 'Asset', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Generation',
        foreignKey: {
          name: 'Generation_userId_fkey',
          columns: ['userId'],
          references: { schema: 'public', table: 'User', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Message',
        foreignKey: {
          name: 'Message_chatId_userId_fkey',
          columns: ['chatId', 'userId'],
          references: { schema: 'public', table: 'Chat', columns: ['id', 'userId'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Message',
        foreignKey: {
          name: 'Message_sourceAssetId_fkey',
          columns: ['sourceAssetId'],
          references: { schema: 'public', table: 'Asset', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'UsagePeriod',
        foreignKey: {
          name: 'UsagePeriod_userId_fkey',
          columns: ['userId'],
          references: { schema: 'public', table: 'User', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
