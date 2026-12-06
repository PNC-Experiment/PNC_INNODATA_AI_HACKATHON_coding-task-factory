import { defineConfig } from "vitest/config";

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
    root: "/repo",
    include: ["packages/zod/src/v4/classic/tests/number.test.ts"],
    watch: false,
    isolate: true,
    typecheck: { enabled: false },
    setupFiles: [],
  },
});
