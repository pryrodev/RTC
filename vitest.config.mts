import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const projectRoot = fileURLToPath(new URL(".", import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      "@": `${projectRoot}src`,
      "server-only": `${projectRoot}tests/mocks/server-only.ts`,
    },
  },
  test: { environment: "node", include: ["tests/**/*.test.ts"] },
});
