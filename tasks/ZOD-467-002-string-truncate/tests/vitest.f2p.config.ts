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
    include: [".harbor-tests/feature.test.ts"],
    watch: false,
    isolate: true,
    typecheck: { enabled: false },
    setupFiles: [],
  },
});
