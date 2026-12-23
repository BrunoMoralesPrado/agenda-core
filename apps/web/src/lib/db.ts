import {
  createDbClient,
  requireDatabaseUrl,
  type DbClient,
  type DbConnection
} from "@agenda-core/db";

const DEFAULT_DB_POOL_MAX = 15;
const MIN_DB_POOL_MAX = 1;
const MAX_DB_POOL_MAX = 50;

const globalForWebDb = globalThis as typeof globalThis & {
  __agendaCoreWebDb?: DbConnection;
};

export function resolvePoolMax(
  rawValue: string | undefined = process.env.DB_POOL_MAX
): number {
  const trimmed = rawValue?.trim();
  if (!trimmed || !/^-?\d+$/.test(trimmed)) {
    return DEFAULT_DB_POOL_MAX;
  }

  const parsed = Number.parseInt(trimmed, 10);
  if (!Number.isSafeInteger(parsed)) {
    return DEFAULT_DB_POOL_MAX;
  }

  return Math.min(MAX_DB_POOL_MAX, Math.max(MIN_DB_POOL_MAX, parsed));
}

export function getWebDb(): DbClient {
  if (!globalForWebDb.__agendaCoreWebDb) {
    globalForWebDb.__agendaCoreWebDb = createDbClient(requireDatabaseUrl(), {
      max: resolvePoolMax()
    });
  }

  return globalForWebDb.__agendaCoreWebDb.db;
}

export async function closeWebDb(): Promise<void> {
  const connection = globalForWebDb.__agendaCoreWebDb;
  globalForWebDb.__agendaCoreWebDb = undefined;

  if (!connection) {
    return;
  }

  await connection.pool.end();
}
