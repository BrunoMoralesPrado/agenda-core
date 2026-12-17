import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import pg, { type PoolConfig } from "pg";
import * as schema from "./schema";

const { Pool } = pg;

export type DbSchema = typeof schema;
export type DbClient = NodePgDatabase<DbSchema>;
export type DbTransaction = Parameters<
  Parameters<DbClient["transaction"]>[0]
>[0];
export type DbExecutor = DbClient | DbTransaction;

export interface CreateDbClientOptions
  extends Omit<PoolConfig, "connectionString"> {
  max?: number;
}

export interface DbConnection {
  readonly db: DbClient;
  readonly pool: pg.Pool;
}

export function createDbClient(
  connectionString: string,
  opts: CreateDbClientOptions = {}
): DbConnection {
  const normalizedUrl = connectionString.trim();
  if (normalizedUrl.length === 0) {
    throw new Error("A non-empty database connectionString is required.");
  }

  const { max = 15, ...restPoolOptions } = opts;
  const pool = new Pool({
    connectionString: normalizedUrl,
    max,
    ...restPoolOptions
  });

  const db = drizzle(pool, { schema });
  return { db, pool };
}
