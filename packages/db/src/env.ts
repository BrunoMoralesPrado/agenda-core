import { existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const currentDir = dirname(fileURLToPath(import.meta.url));
const rootEnvPath = resolve(currentDir, "../../../.env");

export function loadRootEnvIfNeeded(): void {
  const missingDbEnv =
    !process.env.DATABASE_URL || !process.env.DATABASE_MIGRATION_URL;

  if (
    missingDbEnv &&
    existsSync(rootEnvPath) &&
    typeof process.loadEnvFile === "function"
  ) {
    process.loadEnvFile(rootEnvPath);
  }
}

export function requireDatabaseUrl(): string {
  loadRootEnvIfNeeded();
  const url = process.env.DATABASE_URL?.trim();
  if (!url) {
    throw new Error(
      "Missing DATABASE_URL environment variable for @agenda-core/db."
    );
  }
  return url;
}

export function requireDatabaseMigrationUrl(): string {
  loadRootEnvIfNeeded();
  const url = process.env.DATABASE_MIGRATION_URL?.trim();
  if (!url) {
    throw new Error(
      "Missing DATABASE_MIGRATION_URL environment variable for @agenda-core/db."
    );
  }
  return url;
}
