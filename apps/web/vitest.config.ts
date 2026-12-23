import { resolve } from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": resolve(__dirname, "./src")
    }
  },
  test: {
    environment: "node",
    fileParallelism: false,
    testTimeout: 30_000,
    include: ["tests/**/*.test.ts"]
  }
});
