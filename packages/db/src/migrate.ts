import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { createDbClient } from "./client";
import { requireDatabaseMigrationUrl } from "./env";

const currentFile = fileURLToPath(import.meta.url);
const currentDir = dirname(currentFile);
const migrationsFolder = resolve(currentDir, "../drizzle");

export async function runMigrations(connectionString?: string): Promise<void> {
  const url = connectionString ?? requireDatabaseMigrationUrl();
  const { db, pool } = createDbClient(url, { max: 1 });

  try {
    await migrate(db, { migrationsFolder });
  } finally {
    await pool.end();
  }
}

const invokedDirectly =
  process.argv[1] !== undefined && resolve(process.argv[1]) === currentFile;

if (invokedDirectly) {
  runMigrations()
    .then(() => {
      console.info("[db:migrate] Database migrations applied successfully.");
    })
    .catch((error: unknown) => {
      console.error("[db:migrate] Failed to apply database migrations:", error);
      process.exitCode = 1;
    });
}
