// The one database client. Only lib/data/ and prisma/ scripts import it.
// Dev hot reload re-runs modules, so the client lives on globalThis there,
// or every reload would open a new connection pool.

import "dotenv/config";
import postgres from "@prisma/orm-postgres/runtime";
import { contractFromJson } from "@prisma/orm-postgres/static";
import type { Contract } from "./contract.d";
import contractJson from "./contract.json" with { type: "json" };

/** Per server. A studio page reads several things at once, and the direct URL allows 45 connections in all. */
const MAX_CONNECTIONS = 5;

/** Postgres cancels a query that takes longer, so a stuck one can't keep its connection. */
const QUERY_LIMIT_MS = 15_000;

/**
 * A new connection takes over half a second, so dev keeps idle ones through a pause.
 * Deployed servers let go sooner, because all of them share the direct URL's 45.
 */
const IDLE_MS = process.env.NODE_ENV === "production" ? 30_000 : 5 * 60_000;

function connectionUrl(): string {
  // The pooler, once it is chosen (see .env.example). It refuses every connection that asks for a query limit.
  const pooled = process.env["DATABASE_URL_POOLED"];
  if (pooled) return pooled;
  // Prisma's own commands use DATABASE_URL as it is, so a slow migration has no limit.
  const direct = process.env["DATABASE_URL"];
  if (!direct) throw new Error("DATABASE_URL is not set. Add it to .env (see .env.example).");
  const url = new URL(direct);
  // It has to be asked for here: Prisma's proxy sends "no limit" otherwise, which overrides one set on the database.
  url.searchParams.set("statement_timeout", String(QUERY_LIMIT_MS));
  return url.toString();
}

function createDb() {
  return postgres({
    contract: contractFromJson<Contract>(contractJson),
    url: connectionUrl(),
    poolOptions: { connectionTimeoutMillis: 10_000, idleTimeoutMillis: IDLE_MS, max: MAX_CONNECTIONS },
  });
}

type Db = ReturnType<typeof createDb>;

const globalDb = globalThis as unknown as { admuseDb?: Db };

export const db: Db = globalDb.admuseDb ?? createDb();

if (process.env.NODE_ENV !== "production") globalDb.admuseDb = db;
