// One shared Postgres connection pool for all API routes.
// Works with local Docker Postgres and with Neon (use Neon's *pooled* connection string on Vercel).
import { Pool, types } from "pg";

// Return DATE columns as plain 'YYYY-MM-DD' strings (no timezone shifting)
types.setTypeParser(1082, (v) => v);

const globalForPool = globalThis as unknown as { pool?: Pool };

export const pool =
  globalForPool.pool ??
  new Pool({
    connectionString: process.env.DATABASE_URL ?? "postgres://postgres:postgres@localhost:5432/neufin",
    max: 5, // small: each serverless instance opens its own pool
    idleTimeoutMillis: 10_000,
  });

if (process.env.NODE_ENV !== "production") globalForPool.pool = pool;
