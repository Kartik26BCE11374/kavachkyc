import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const repoRoot = fileURLToPath(new URL("../..", import.meta.url));

export default defineConfig({
  test: {
    root: repoRoot,
    include: ["test/frontend/**/*.test.ts"],
    environment: "node",
  },
});
