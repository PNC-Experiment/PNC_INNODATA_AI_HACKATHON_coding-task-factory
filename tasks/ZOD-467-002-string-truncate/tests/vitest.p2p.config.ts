import { defineConfig } from "vitest/config";

const repoRoot = process.env.HARBOR_REPO_ROOT ?? "/repo";

export default defineConfig({
  resolve: {
    conditions: ["@zod/source", "default"],
    externalConditions: ["@zod/source", "default"],
  },
  ssr: {
    resolve: {
      conditions: ["@zod/source", "default"],
      externalConditions: ["@zod/source", "default"],
    },
  },
  test: {
    root: repoRoot,
    include: ["packages/zod/src/v4/classic/tests/string.test.ts"],
    watch: false,
    isolate: true,
    typecheck: { enabled: false },
    setupFiles: [],
  },
});
