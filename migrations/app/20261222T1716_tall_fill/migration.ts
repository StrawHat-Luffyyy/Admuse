#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/3256fe1aa0548e74ce4fbb9c8f53053c4b0e64f4d9ffc0e89a909544343b1799/contract';
import startContract from '../../snapshots/3256fe1aa0548e74ce4fbb9c8f53053c4b0e64f4d9ffc0e89a909544343b1799/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/c3d881cfaea966f60a5f2dab32577ae6e4aacaa18f072ecf71269f659b50e8e5/contract';
import endContract from '../../snapshots/c3d881cfaea966f60a5f2dab32577ae6e4aacaa18f072ecf71269f659b50e8e5/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, sql } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.dropCheckConstraint({
        schema: 'public',
        table: 'Asset',
        constraint: 'Asset_kind_check_2cc61f4a',
      }),
      this.dropCheckConstraint({
        schema: 'public',
        table: 'Generation',
        constraint: 'Generation_action_check_41d43407',
      }),
      this.dropCheckConstraint({
        schema: 'public',
        table: 'Generation',
        constraint: 'generation_message_by_action_da875e00',
      }),
      this.dropIndex({
        schema: 'public',
        table: 'Generation',
        index: 'generation_one_live_fill_or_upscale_7b048870',
      }),
      this.addCheckConstraint({
        schema: 'public',
        table: 'Asset',
        constraint: 'Asset_kind_check_63942c61',
        expression: sql`"kind" IN ('product', 'variation', 'fill', 'fill_tall', 'upscale')`,
      }),
      this.addCheckConstraint({
        schema: 'public',
        table: 'Generation',
        constraint: 'Generation_action_check_e663524a',
        expression: sql`"action" IN ('generate', 'edit', 'background', 'remove', 'fill', 'fill_tall', 'upscale')`,
      }),
      this.addCheckConstraint({
        schema: 'public',
        table: 'Generation',
        constraint: 'generation_message_by_action_11abaac6',
        expression: sql`("action" IN ('fill', 'fill_tall', 'upscale')) = ("messageId" IS NULL)`,
      }),
      this.createIndex({
        schema: 'public',
        table: 'Generation',
        index: 'generation_one_live_fill_or_upscale_96bab271',
        columns: ['sourceAssetId', 'action'],
        extras: {
          where: sql`"action" IN ('fill', 'fill_tall', 'upscale') AND "status" <> 'failed'`,
          unique: true,
        },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
