#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/3256fe1aa0548e74ce4fbb9c8f53053c4b0e64f4d9ffc0e89a909544343b1799/contract';
import endContract from '../../snapshots/3256fe1aa0548e74ce4fbb9c8f53053c4b0e64f4d9ffc0e89a909544343b1799/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/663fdbc568195bd30870a87298071fca3708d94fa40e7a31d4b247fb2cbe2fdd/contract';
import startContract from '../../snapshots/663fdbc568195bd30870a87298071fca3708d94fa40e7a31d4b247fb2cbe2fdd/contract.json' with { type: 'json' };
import {
  Migration,
  MigrationCLI,
  checkExpression,
  col,
  primaryKey,
  sql,
} from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createTable({
        schema: 'public',
        table: 'RateLimit',
        columns: [
          col('count', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('key', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('windowStart', 'timestamptz', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-string@1' },
          }),
        ],
        constraints: [
          primaryKey(['key', 'windowStart']),
          checkExpression('rate_limit_count_positive_e5a6c4f8', sql`"count" > 0`),
          checkExpression(
            'rate_limit_key_length_2db43d42',
            sql`char_length("key") BETWEEN 1 AND 200`,
          ),
        ],
      }),
      this.addColumn({
        schema: 'public',
        table: 'Asset',
        column: col('providerAssetId', 'text', { codecRef: { codecId: 'pg/text@1' } }),
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
