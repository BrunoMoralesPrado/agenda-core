import { defineConfig } from "drizzle-kit";
import { loadRootEnvIfNeeded } from "./src/env";

loadRootEnvIfNeeded();

const migrationUrl =
  process.env.DATABASE_MIGRATION_URL?.trim() ||
  process.env.DATABASE_URL?.trim();

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/schema.ts",
  out: "./drizzle",
  ...(migrationUrl ? { dbCredentials: { url: migrationUrl } } : {})
});
