import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";
import { loadEnvFile } from "node:process";

loadEnvFile(".env.local");
export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      "server-only": fileURLToPath(new URL("./tests/empty.ts", import.meta.url)),
    },
  },
  test: { fileParallelism: false, testTimeout: 20000 },
});
