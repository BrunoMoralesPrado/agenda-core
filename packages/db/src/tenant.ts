import { TenantContextMissingError } from "@agenda-core/core";
import { sql } from "drizzle-orm";
import type { DbClient, DbExecutor, DbTransaction } from "./client";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidUuid(value: string): boolean {
  return UUID_REGEX.test(value);
}

export function isDbTransaction(executor: DbExecutor): executor is DbTransaction {
  return "rollback" in executor && typeof executor.rollback === "function";
}

export async function withTenant<T>(
  db: DbClient,
  tenantId: string,
  fn: (tx: DbTransaction) => Promise<T>
): Promise<T> {
  const normalizedTenantId = typeof tenantId === "string" ? tenantId.trim() : "";
  if (normalizedTenantId.length === 0 || !isValidUuid(normalizedTenantId)) {
    throw new TenantContextMissingError(
      "Se requiere un tenantId UUID válido para ejecutar consultas con aislamiento multi-tenant."
    );
  }

  return db.transaction(async (tx) => {
    await tx.execute(
      sql`SELECT set_config('app.tenant_id', ${normalizedTenantId}, true)`
    );
    return fn(tx);
  });
}
