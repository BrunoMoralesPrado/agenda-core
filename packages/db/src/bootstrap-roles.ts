import { readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { loadRootEnvIfNeeded, requireDatabaseMigrationUrl } from "./env";

const { Client } = pg;

const DEFAULT_DEV_APP_USER_PASSWORD = "app_user_dev_pass";

const currentFile = fileURLToPath(import.meta.url);
const currentDir = dirname(currentFile);
const bootstrapSqlPath = resolve(currentDir, "../scripts/bootstrap-roles.sql");

export async function bootstrapRoles(
  connectionString?: string,
  appUserPassword?: string
): Promise<void> {
  loadRootEnvIfNeeded();
  const url = connectionString ?? requireDatabaseMigrationUrl();
  const resolvedPassword =
    appUserPassword?.trim() ||
    process.env.APP_USER_PASSWORD?.trim() ||
    DEFAULT_DEV_APP_USER_PASSWORD;

  const sqlContent = await readFile(bootstrapSqlPath, "utf8");
  const client = new Client({ connectionString: url });

  await client.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT set_config('app.bootstrap_password', $1, true)", [
      resolvedPassword
    ]);
    await client.query(sqlContent);
    await client.query("COMMIT");
  } catch (error: unknown) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    await client.end();
  }
}

const invokedDirectly =
  process.argv[1] !== undefined && resolve(process.argv[1]) === currentFile;

if (invokedDirectly) {
  bootstrapRoles()
    .then(() => {
      console.info("[db:bootstrap] Role app_user verified and configured.");
    })
    .catch((error: unknown) => {
      console.error("[db:bootstrap] Failed to bootstrap database roles:", error);
      process.exitCode = 1;
    });
}
