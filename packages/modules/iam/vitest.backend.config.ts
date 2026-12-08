import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    testTimeout: 15_000,
    hookTimeout: 30_000,
    maxWorkers: 4,
    environment: "node",
    include: ["src/shared/**/*.test.ts", "src/backend/**/*.test.ts"],
    setupFiles: ["src/backend/__tests__/setup.ts"],
    coverage: {
      provider: "v8",
      reporter: ["text-summary"],
      // Whole-tree basis: without `include`, only files a test happened to load
      // enter the denominator, so an untested use-case would be invisible.
      include: ["src/backend/**/*.ts", "src/shared/**/*.ts"],
      exclude: ["src/backend/__tests__/**", "**/*.d.ts"],
      // Baseline measured 2026-12-08 (whole tree). Raise as coverage improves;
      // never lower a floor to unblock a change.
      thresholds: {
        lines: 43,
        statements: 42,
        functions: 38,
        branches: 37,
      },
    },
  },
});
