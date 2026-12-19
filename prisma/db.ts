// The one database client. Only lib/data/ and prisma/ scripts import it.
// Dev hot reload re-runs modules, so the client lives on globalThis there,
// or every reload would open a new connection pool.

import "dotenv/config";
import postgres from "@prisma/orm-postgres/runtime";
import { contractFromJson } from "@prisma/orm-postgres/static";
import type { Contract } from "./contract.d";
import contractJson from "./contract.json" with { type: "json" };

function createDb() {
  const url = process.env["DATABASE_URL"];
  if (!url) throw new Error("DATABASE_URL is not set. Add it to .env (see .env.example).");
  return postgres({
    contract: contractFromJson<Contract>(contractJson),
    url,
    poolOptions: { connectionTimeoutMillis: 10_000, idleTimeoutMillis: 30_000 },
  });
}

type Db = ReturnType<typeof createDb>;

const globalDb = globalThis as unknown as { admuseDb?: Db };

export const db: Db = globalDb.admuseDb ?? createDb();

if (process.env.NODE_ENV !== "production") globalDb.admuseDb = db;
